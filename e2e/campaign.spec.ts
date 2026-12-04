import { expect, test } from "@playwright/test";
import { auth, createUser, day, sql } from "./support";

// Une campagne en cours crédite TOUS les comptes créés : ce fichier tourne seul, après les autres (projet « campagnes »
// de playwright.config.ts), pour ne pas fausser leurs comptes de pass.
test.describe.configure({ mode: "serial" });

async function walletCount(request: Parameters<typeof createUser>[0], token: string) {
  const response = await request.get("/api/v1/users/me/trip-passes", { headers: { Authorization: `Bearer ${token}` } });
  expect(response.status()).toBe(200);
  return (await response.json()).wallet.count as number;
}

test.describe("Campagnes d'inscription", () => {
  test("seul un admin crée une campagne, jamais deux en même temps ni avec des dates incohérentes", async ({ request }) => {
    const [admin, user] = [await createUser(request, { admin: true }), await createUser(request)];
    const campaign = { name: "Lancement", startsOn: day(0), endsOn: day(5), passCount: 2, passExpiresOn: day(30) };

    expect((await request.post("/api/v1/admin/campaigns", { headers: auth(user), data: campaign })).status()).toBe(403);
    expect((await request.post("/api/v1/admin/campaigns", { headers: auth(admin), data: { ...campaign, endsOn: day(-1) } })).status()).toBe(400);
    expect((await request.post("/api/v1/admin/campaigns", { headers: auth(admin), data: { ...campaign, passExpiresOn: day(2) } })).status()).toBe(400);
    expect((await request.post("/api/v1/admin/campaigns", { headers: auth(admin), data: { ...campaign, passCount: 11 } })).status()).toBe(400);
    expect((await request.post("/api/v1/admin/campaigns", { headers: auth(admin), data: { ...campaign, extra: true } })).status()).toBe(400);

    expect((await request.post("/api/v1/admin/campaigns", { headers: auth(admin), data: campaign })).status()).toBe(204);
    const overlap = await request.post("/api/v1/admin/campaigns", { headers: auth(admin), data: { ...campaign, startsOn: day(3), endsOn: day(8), passExpiresOn: undefined } });
    expect(overlap.status()).toBe(409);
    expect((await overlap.json()).error).toBe("CAMPAIGN_OVERLAP");
  });

  test("pendant la campagne, un nouveau compte reçoit ses pass ; terminée, plus rien", async ({ request }) => {
    const admin = await createUser(request, { admin: true });
    const { campaigns } = await (await request.get("/api/v1/admin/campaigns", { headers: auth(admin) })).json();
    const active = campaigns.find((campaign: { status: string }) => campaign.status === "active");
    expect(active.name).toBe("Lancement");

    const newcomer = await createUser(request);
    expect(await walletCount(request, newcomer.token)).toBe(2);
    const [pass] = await sql<{ campaign_id: number; expires_at: Date }>("select campaign_id, expires_at from trip_pass where user_id = $1", [newcomer.id]);
    expect(pass.campaign_id).toBe(active.id);
    expect(pass.expires_at).not.toBeNull();

    expect((await request.delete(`/api/v1/admin/campaigns/${active.id}`, { headers: auth(admin) })).status()).toBe(204);
    const late = await createUser(request);
    expect(await walletCount(request, late.token)).toBe(0);
    // Les pass déjà donnés restent.
    expect(await walletCount(request, newcomer.token)).toBe(2);

    const after = (await (await request.get("/api/v1/admin/campaigns", { headers: auth(admin) })).json()).campaigns.find((campaign: { id: number }) => campaign.id === active.id);
    expect(after.status).toBe("ended");
    expect(after.accounts).toBeGreaterThanOrEqual(1);
    const [logged] = await sql<{ count: number }>("select count(*)::int as count from admin_action where action = 'campaign.end' and target_id = $1", [String(active.id)]);
    expect(logged.count).toBe(1);
  });

  test("une campagne à venir se supprime", async ({ request }) => {
    const admin = await createUser(request, { admin: true });
    const future = { name: "Été", startsOn: day(60), endsOn: day(70), passCount: 1 };
    expect((await request.post("/api/v1/admin/campaigns", { headers: auth(admin), data: future })).status()).toBe(204);
    const { campaigns } = await (await request.get("/api/v1/admin/campaigns", { headers: auth(admin) })).json();
    const upcoming = campaigns.find((campaign: { name: string }) => campaign.name === "Été");
    expect(upcoming.status).toBe("upcoming");
    expect((await request.delete(`/api/v1/admin/campaigns/${upcoming.id}`, { headers: auth(admin) })).status()).toBe(204);
    expect((await request.delete(`/api/v1/admin/campaigns/${upcoming.id}`, { headers: auth(admin) })).status()).toBe(404);
  });
});
