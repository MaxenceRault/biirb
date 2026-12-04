import { createHmac, randomInt } from "node:crypto";
import { type APIRequestContext, expect, test } from "@playwright/test";
import { auth, createTrip, createUser, getTrip, sql, type TestUser } from "./support";

function signed(body: object) {
  const raw = JSON.stringify(body);
  return { raw, signature: createHmac("sha256", process.env.E2E_BMC_WEBHOOK_SECRET!).update(raw).digest("hex") };
}

// Événement Buy Me a Coffee signé, comme l'enverrait Buy Me a Coffee (extra 1 : pass seul, extra 2 : lot de 3).
async function webhook(request: APIRequestContext, type: string, data: object) {
  const { raw, signature } = signed({ type, live_mode: true, data });
  const response = await request.post("/api/v1/payments/buymeacoffee", {
    headers: { "x-signature-sha256": signature, "Content-Type": "application/json" },
    data: raw,
  });
  expect(response.ok()).toBe(true);
}

async function myPasses(request: APIRequestContext, user: TestUser) {
  const response = await request.get("/api/v1/users/me/trip-passes", { headers: auth(user) });
  expect(response.status()).toBe(200);
  return response.json();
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

test.describe("Lot de pass voyage", () => {
  test("commandé depuis le profil après les CGV, 3 pass dans « mes pass », webhook rejoué sans doublon", async ({ request }) => {
    const user = await createUser(request);
    expect((await myPasses(request, user)).pack).toMatchObject({ size: 3, priceEur: 24.99 });

    const unchecked = await request.post("/api/v1/users/me/trip-passes/checkout", {
      headers: auth(user),
      data: { product: "pack", acceptSales: true },
    });
    expect(unchecked.status()).toBe(400);
    const single = await request.post("/api/v1/users/me/trip-passes/checkout", {
      headers: auth(user),
      data: { product: "single", acceptSales: true, waiveWithdrawal: true },
    });
    expect((await single.json()).url).toBe("https://buymeacoffee.com/biirb-e2e/e/1");
    const order = await request.post("/api/v1/users/me/trip-passes/checkout", {
      headers: auth(user),
      data: { product: "pack", acceptSales: true, waiveWithdrawal: true },
    });
    expect(order.status()).toBe(200);
    expect((await order.json()).url).toBe("https://buymeacoffee.com/biirb-e2e/e/2");

    const payment = { id: randomInt(1, 2 ** 47), status: "succeeded", amount: 24.99, currency: "EUR", supporter_email: user.email, extras: [{ id: 2 }] };
    await webhook(request, "extra_purchase.created", payment);
    await webhook(request, "extra_purchase.created", payment);
    expect((await myPasses(request, user)).wallet.count).toBe(3);

    // Montant réparti au centime, consentements de la commande copiés sur chaque pass.
    const [row] = await sql<{ total: string; consents: number }>(
      "select sum(amount)::text as total, count(sales_terms_version)::int as consents from trip_pass where user_id = $1",
      [user.id],
    );
    expect(row).toEqual({ total: "24.99", consents: 3 });
  });

  test("un pass du lot s'active sur un voyage ; remboursé, tout le lot est retiré", async ({ request }) => {
    const user = await createUser(request);
    const payment = { id: randomInt(1, 2 ** 47), status: "succeeded", amount: 24.99, currency: "EUR", supporter_email: user.email, extras: [{ id: 2 }] };
    await webhook(request, "extra_purchase.created", payment);
    const tripId = await createTrip(request, user);
    expect((await getTrip(request, user, tripId)).pass.packAvailable).toBe(true);
    expect((await request.post(`/api/v1/trips/${tripId}/pass/activate`, { headers: auth(user) })).status()).toBe(204);
    expect((await getTrip(request, user, tripId)).pass.wallet.count).toBe(2);

    await webhook(request, "extra_purchase.refunded", { ...payment, status: "refunded" });
    const trip = await getTrip(request, user, tripId);
    expect(trip.pass.active).toBe(false);
    expect(trip.pass.wallet.count).toBe(0);
  });

  test("remboursement (#110) : état visible par l'admin, lien vers la transaction, une seule entrée au journal même rejoué", async ({ request }) => {
    const [user, admin] = [await createUser(request), await createUser(request, { admin: true })];
    const payment = { id: randomInt(1, 2 ** 47), status: "succeeded", amount: 9.99, currency: "EUR", supporter_email: user.email, extras: [{ id: 1 }] };
    await webhook(request, "extra_purchase.created", payment);
    const tripId = await createTrip(request, user);
    await request.post(`/api/v1/trips/${tripId}/pass/activate`, { headers: auth(user) });
    expect((await getTrip(request, user, tripId)).pass.active).toBe(true);

    await webhook(request, "extra_purchase.refunded", { ...payment, status: "refunded" });
    await webhook(request, "extra_purchase.refunded", { ...payment, status: "refunded" });
    expect((await getTrip(request, user, tripId)).pass.active).toBe(false);

    const { transactions } = await (await request.get(`/api/v1/admin/users/${user.id}/transactions`, { headers: auth(admin) })).json();
    expect(transactions).toEqual([
      expect.objectContaining({
        kind: "trip_pass",
        status: "refunded",
        bmc_payment_id: String(payment.id),
        transaction_url: `https://studio.buymeacoffee.com/biirb-e2e/transactions/${payment.id}`,
      }),
    ]);
    const logged = await sql<{ admin_id: string | null; details: unknown }>(
      "select admin_id, details from admin_action where action = 'trip_pass.refund' and target_type = 'payment' and target_id = $1",
      [String(payment.id)],
    );
    expect(logged).toEqual([{ admin_id: null, details: { passes: 1, activated: 1 } }]);
  });

  test("don remboursé (#110) : rôle mécène rendu, une seule entrée au journal", async ({ request }) => {
    const user = await createUser(request);
    const donation = { id: randomInt(1, 2 ** 47), status: "succeeded", amount: 5, currency: "EUR", supporter_email: user.email };
    await webhook(request, "donation.created", donation);
    expect((await sql<{ role: string }>("select role from users where id = $1", [user.id]))[0].role).toBe("patron");

    await webhook(request, "donation.refunded", { ...donation, status: "refunded" });
    await webhook(request, "donation.refunded", { ...donation, status: "refunded" });
    expect((await sql<{ role: string }>("select role from users where id = $1", [user.id]))[0].role).toBe("traveler");
    const logged = await sql("select details from admin_action where action = 'donation.refund' and target_id = $1", [String(donation.id)]);
    expect(logged).toEqual([{ details: { roleRestored: true } }]);
  });

  test("payé moins que le prix du lot : aucun pass", async ({ request }) => {
    const user = await createUser(request);
    await webhook(request, "extra_purchase.created", {
      id: randomInt(1, 2 ** 47),
      status: "succeeded",
      amount: 9.99,
      currency: "EUR",
      supporter_email: user.email,
      extras: [{ id: 2 }],
    });
    expect((await myPasses(request, user)).wallet.count).toBe(0);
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
