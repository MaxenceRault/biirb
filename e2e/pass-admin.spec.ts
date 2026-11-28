import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { auth, createTrip, createUser, getTrip, sql } from "./support";

function signed(body: object) {
  const raw = JSON.stringify(body);
  return { raw, signature: createHmac("sha256", process.env.E2E_BMC_WEBHOOK_SECRET!).update(raw).digest("hex") };
}

test.describe("Pass voyage", () => {
  test("pass offert par un admin, activé par le voyageur sur son voyage", async ({ request }) => {
    const [admin, user] = [await createUser(request, { admin: true }), await createUser(request)];
    const tripId = await createTrip(request, user);
    const gift = await request.post("/api/v1/admin/trip-passes/wallet", { headers: auth(admin), data: { username: user.username, count: 1 } });
    expect(gift.status()).toBe(204);

    expect((await getTrip(request, user, tripId)).pass.wallet.count).toBe(1);
    expect((await request.post(`/api/v1/trips/${tripId}/pass/activate`, { headers: auth(user) })).status()).toBe(204);
    const trip = await getTrip(request, user, tripId);
    expect(trip.pass.active).toBe(true);
    expect(trip.pass.wallet.count).toBe(0);
    const again = await request.post(`/api/v1/trips/${tripId}/pass/activate`, { headers: auth(user) });
    expect(again.status()).toBe(409);
  });

  test("date limite d'activation passée : le pass n'est plus utilisable", async ({ request }) => {
    const [admin, user] = [await createUser(request, { admin: true }), await createUser(request)];
    const tripId = await createTrip(request, user);
    await request.post("/api/v1/admin/trip-passes/wallet", { headers: auth(admin), data: { username: user.username, count: 1 } });
    await sql("update trip_pass set expires_at = now() - interval '1 day' where user_id = $1", [user.id]);
    const response = await request.post(`/api/v1/trips/${tripId}/pass/activate`, { headers: auth(user) });
    expect((await response.json()).error).toBe("NO_WALLET_PASS");
  });

  test("seul un admin offre des pass", async ({ request }) => {
    const user = await createUser(request);
    const response = await request.post("/api/v1/admin/trip-passes/wallet", { headers: auth(user), data: { username: user.username, count: 5 } });
    expect(response.status()).toBe(403);
  });

  test("paiement Buy Me a Coffee : signature vérifiée, achat sans voyage rangé dans « mes pass »", async ({ request }) => {
    const user = await createUser(request);
    const forged = await request.post("/api/v1/payments/buymeacoffee", { headers: { "x-signature-sha256": "0".repeat(64) }, data: { type: "x" } });
    expect(forged.status()).toBe(401);

    const { raw, signature } = signed({
      type: "extra_purchase.created",
      live_mode: true,
      data: { id: Date.now(), status: "succeeded", amount: 9.99, currency: "EUR", supporter_email: user.email, extras: [{ id: 1 }] },
    });
    const paid = await request.post("/api/v1/payments/buymeacoffee", {
      headers: { "x-signature-sha256": signature, "Content-Type": "application/json" },
      data: raw,
    });
    expect(paid.ok()).toBe(true);
    const tripId = await createTrip(request, user);
    expect((await getTrip(request, user, tripId)).pass.wallet.count).toBe(1);
  });
});

test.describe("Administration", () => {
  test("réservée aux admins, rôle relu en base", async ({ request }) => {
    const user = await createUser(request);
    expect((await request.get("/api/v1/admin/users", { headers: auth(user) })).status()).toBe(403);
    await sql("update users set role = 'admin' where id = $1", [user.id]);
    // Même token : le rôle n'est jamais lu dans le JWT.
    expect((await request.get("/api/v1/admin/users", { headers: auth(user) })).status()).toBe(200);
  });

  test("liste des utilisateurs : jamais d'email ni de hash", async ({ request }) => {
    const admin = await createUser(request, { admin: true });
    const text = await (await request.get("/api/v1/admin/users", { headers: auth(admin) })).text();
    expect(text).not.toContain("@example.com");
    expect(text).not.toContain("password");
  });

  test("toute action est inscrite au journal", async ({ request }) => {
    const [admin, user] = [await createUser(request, { admin: true }), await createUser(request)];
    await request.post("/api/v1/admin/trip-passes/wallet", { headers: auth(admin), data: { username: user.username, count: 1 } });
    const rows = await sql("select action from admin_action where admin_id = $1", [admin.id]);
    expect(rows.map((row) => row.action)).toContain("trip_pass.gift_wallet");
  });
});
