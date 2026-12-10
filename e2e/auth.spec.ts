import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { auth, BASE_URL, createUser, login, ORIGIN, PASSWORD, signToken } from "./support";

test.describe("Inscription et connexion", () => {
  test("inscription : compte créé, token et cookie de session", async ({ request }) => {
    const response = await request.post("/api/v1/auth/register", {
      headers: ORIGIN,
      data: { name: "Nouveau", email: `e2e-${randomUUID()}@example.com`, password: PASSWORD, acceptTerms: true },
    });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.token).toBeTruthy();
    expect(body.user).not.toHaveProperty("password_hash");
    expect(response.headers()["set-cookie"]).toContain("brb_refresh=");
    expect(response.headers()["set-cookie"]).toContain("HttpOnly");
  });

  test("inscription refusée sans les CGU, ou avec un champ inconnu", async ({ request }) => {
    const base = { name: "Test", email: `e2e-${randomUUID()}@example.com`, password: PASSWORD };
    expect((await request.post("/api/v1/auth/register", { headers: ORIGIN, data: { ...base, acceptTerms: false } })).status()).toBe(400);
    expect((await request.post("/api/v1/auth/register", { headers: ORIGIN, data: { ...base, acceptTerms: true, role: "admin" } })).status()).toBe(400);
  });

  test("email déjà utilisé : 409", async ({ request }) => {
    const user = await createUser(request);
    const response = await request.post("/api/v1/auth/register", {
      headers: ORIGIN,
      data: { name: "Doublon", email: user.email, password: PASSWORD, acceptTerms: true },
    });
    expect(response.status()).toBe(409);
  });

  test("connexion : mauvais mot de passe et compte inconnu donnent le même message", async ({ request }) => {
    const user = await createUser(request);
    const wrong = await request.post("/api/v1/auth/login", { headers: ORIGIN, data: { email: user.email, password: "mauvais-mdp", remember: false } });
    const unknown = await request.post("/api/v1/auth/login", {
      headers: ORIGIN,
      data: { email: `e2e-${randomUUID()}@example.com`, password: "mauvais-mdp", remember: false },
    });
    expect(wrong.status()).toBe(401);
    expect(unknown.status()).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  test("connexion réussie avec le bon mot de passe", async ({ request }) => {
    const user = await createUser(request);
    const response = await request.post("/api/v1/auth/login", { headers: ORIGIN, data: { email: user.email, password: PASSWORD, remember: true } });
    expect(response.status()).toBe(200);
    expect((await response.json()).token).toBeTruthy();
  });

  test("bruteforce : trop d'échecs sur un même email → 429", async ({ request }) => {
    const user = await createUser(request);
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 12; attempt++) {
      const response = await request.post("/api/v1/auth/login", { headers: ORIGIN, data: { email: user.email, password: "mauvais-mdp", remember: false } });
      statuses.push(response.status());
    }
    expect(statuses).toContain(429);
  });
});

test.describe("Accès aux données privées", () => {
  test("sans token, token falsifié ou expiré : 401", async ({ request }) => {
    const user = await createUser(request);
    expect((await request.get("/api/v1/users/me")).status()).toBe(401);
    expect((await request.get("/api/v1/users/me", { headers: { Authorization: "Bearer pas.un.token" } })).status()).toBe(401);
    const expired = await signToken(user.id, Math.floor(Date.now() / 1000) - 60);
    expect((await request.get("/api/v1/users/me", { headers: { Authorization: `Bearer ${expired}` } })).status()).toBe(401);
    expect((await request.get("/api/v1/users/me", { headers: auth(user) })).status()).toBe(200);
  });

  test("profil : jamais de hash ni de champ interne", async ({ request }) => {
    const user = await createUser(request);
    const me = await (await request.get("/api/v1/users/me", { headers: auth(user) })).json();
    expect(JSON.stringify(me)).not.toContain("password");
  });

  test("refresh rejoué : toléré juste après une coupure réseau, jamais plus tard ni après une déconnexion", async ({ playwright }) => {
    const { sql } = await import("./support");
    // Cookie envoyé à la main : un navigateur qui n'a pas reçu la réponse garde l'ancien.
    const api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: { cookies: [], origins: [] } });
    const user = await createUser(api);
    const cookieOf = (header: string | undefined) => header?.match(/brb_refresh=[^;]+/)?.[0] ?? "";
    const signIn = async () => cookieOf((await api.post("/api/v1/auth/login", { headers: ORIGIN, data: { email: user.email, password: PASSWORD, remember: true } })).headers()["set-cookie"]);
    const refresh = async (cookie: string) => {
      const response = await fetch(`${BASE_URL}/api/v1/auth/refresh`, { method: "POST", headers: { ...ORIGIN, Cookie: cookie } });
      return { status: response.status, cookie: cookieOf(response.headers.get("set-cookie") ?? undefined) };
    };

    const first = await signIn();
    expect((await refresh(first)).status).toBe(200);
    const retried = await refresh(first);
    expect(retried.status).toBe(200);

    // Plus d'une minute après sa rotation : vol supposé, toute la session est coupée.
    await sql("update refresh_token set revoked_at = revoked_at - interval '2 minutes' where user_id = $1 and revoked_at is not null", [user.id]);
    expect((await refresh(first)).status).toBe(401);
    expect((await refresh(retried.cookie)).status).toBe(401);

    const second = await signIn();
    const current = await refresh(second);
    await fetch(`${BASE_URL}/api/v1/auth/logout`, { method: "POST", headers: { ...ORIGIN, Cookie: current.cookie } });
    expect((await refresh(second)).status).toBe(401);
    expect((await refresh(current.cookie)).status).toBe(401);
    await api.dispose();
  });

  test("refresh sans en-tête Origin : 403", async ({ request }) => {
    expect((await request.post("/api/v1/auth/refresh")).status()).toBe(403);
  });
});

test.describe("Interface de connexion", () => {
  test("connexion depuis le formulaire, puis accès au planificateur @mobile", async ({ page, request }) => {
    const user = await createUser(request);
    await login(page, user);
    await page.goto("/planner");
    await expect(page.getByRole("heading", { name: "Mes voyages" })).toBeVisible();
  });
});
