import { randomInt } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { auth, createTrip, createUser, PASSWORD, sql, type TestUser } from "./support";

type PassRow = { trip_id: number | null; user_id: string | null; payer_email_hash: string | null; payer_email_hint: string | null; revoked_at: string | null; void_reason: string | null };

// Achat Buy Me a Coffee du compte : sur un voyage (activé) ou dans « mes pass » (tripId null).
async function paidPass(user: TestUser, tripId: string | null) {
  const paymentId = randomInt(1, 2 ** 31);
  await sql(
    `insert into trip_pass (trip_id, user_id, bmc_payment_id, amount, currency, payer_email_hash, payer_email_hint, assigned_at)
     select (select id from trip where public_id = $1), $2, $3, 9.99, 'EUR', repeat('a', 64), 'e2***@example.com',
            case when $1::uuid is null then null else now() end`,
    [tripId, user.id, paymentId],
  );
  return paymentId;
}

async function passOf(paymentId: number) {
  const [row] = await sql<PassRow>(
    "select trip_id, user_id, payer_email_hash, payer_email_hint, revoked_at, void_reason from trip_pass where bmc_payment_id = $1",
    [paymentId],
  );
  return row;
}

async function share(request: APIRequestContext, owner: TestUser, member: TestUser, tripId: string) {
  await request.post(`/api/v1/trips/${tripId}/members`, { headers: auth(owner), data: { username: member.username, role: "editor" } });
  const { invitations } = await (await request.get("/api/v1/trips/invitations", { headers: auth(member) })).json();
  await request.patch(`/api/v1/trips/invitations/${invitations[0].id}`, { headers: auth(member), data: { accepted: true } });
}

test.describe("Suppression du compte (#112)", () => {
  test("par son titulaire : voyage partagé transmis, achats gardés sans email, pass non activé retiré, trace", async ({ request }) => {
    const [owner, editor] = [await createUser(request), await createUser(request)];
    const shared = await createTrip(request, owner);
    const alone = await createTrip(request, owner);
    await share(request, owner, editor, shared);
    const [onShared, onAlone, inWallet] = [await paidPass(owner, shared), await paidPass(owner, alone), await paidPass(owner, null)];

    const preview = await (await request.get("/api/v1/users/me/deletion", { headers: auth(owner) })).json();
    expect(preview).toEqual({ ownedShared: 1, ownedAlone: 1, memberOf: 0, walletPasses: 1 });

    expect((await request.delete("/api/v1/users/me", { headers: auth(owner), data: { password: "pas-le-bon" } })).status()).toBe(403);
    expect((await request.delete("/api/v1/users/me", { headers: auth(owner), data: { password: PASSWORD } })).status()).toBe(204);

    const trip = await (await request.get(`/api/v1/trips/${shared}`, { headers: auth(editor) })).json();
    expect(trip.role).toBe("owner");
    expect((await sql("select 1 from trip where public_id = $1", [alone])).length).toBe(0);

    for (const paymentId of [onShared, onAlone, inWallet]) {
      expect(await passOf(paymentId)).toMatchObject({ user_id: null, payer_email_hash: null, payer_email_hint: null });
    }
    expect(await passOf(onShared)).toMatchObject({ revoked_at: null, void_reason: null });
    expect((await passOf(onShared)).trip_id).not.toBeNull();
    expect(await passOf(onAlone)).toMatchObject({ trip_id: null, void_reason: "trip_deleted" });
    expect(await passOf(inWallet)).toMatchObject({ trip_id: null, void_reason: "account_deleted" });
    // Jamais proposé à l'admin comme achat « à rattacher ».
    const unassigned = await sql("select 1 from trip_pass where bmc_payment_id = $1 and revoked_at is null", [inWallet]);
    expect(unassigned).toHaveLength(0);

    const [trace] = await sql("select requested_by, admin_id, transferred_trips, deleted_trips, forfeited_passes from account_deletion where user_id = $1", [owner.id]);
    expect(trace).toEqual({ requested_by: "self", admin_id: null, transferred_trips: 1, deleted_trips: 1, forfeited_passes: 1 });
  });

  test("voyage supprimé : la vente de son pass reste, sans revenir dans « mes pass »", async ({ request }) => {
    const owner = await createUser(request);
    const tripId = await createTrip(request, owner);
    const paymentId = await paidPass(owner, tripId);
    expect((await request.delete(`/api/v1/trips/${tripId}`, { headers: auth(owner) })).ok()).toBe(true);

    expect(await passOf(paymentId)).toMatchObject({ trip_id: null, user_id: owner.id, void_reason: "trip_deleted" });
    const { wallet } = await (await request.get("/api/v1/users/me/trip-passes", { headers: auth(owner) })).json();
    expect(wallet.count).toBe(0);
  });

  test("par un admin : trace à son nom ; un ancien admin qui a offert des pass peut supprimer son compte", async ({ request }) => {
    const [admin, giver, target] = [await createUser(request, { admin: true }), await createUser(request, { admin: true }), await createUser(request)];
    const gift = await request.post("/api/v1/admin/trip-passes/wallet", { headers: auth(giver), data: { username: target.username, count: 1 } });
    expect(gift.ok()).toBe(true);

    await sql("update users set role = 'traveler' where id = $1", [giver.id]);
    expect((await request.delete("/api/v1/users/me", { headers: auth(giver), data: { password: PASSWORD } })).status()).toBe(204);
    const [kept] = await sql("select granted_by from trip_pass where user_id = $1", [target.id]);
    expect(kept).toEqual({ granted_by: null });

    expect((await request.delete(`/api/v1/admin/users/${target.id}`, { headers: auth(admin) })).ok()).toBe(true);
    const [trace] = await sql("select requested_by, admin_id, forfeited_passes from account_deletion where user_id = $1", [target.id]);
    expect(trace).toEqual({ requested_by: "admin", admin_id: admin.id, forfeited_passes: 1 });
  });
});
