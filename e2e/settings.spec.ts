import { expect, test } from "@playwright/test";
import { auth, createPost, createUser, login, ORIGIN, PASSWORD, sql } from "./support";

const openSessions = async (userId: string) =>
  Number((await sql<{ count: string }>("select count(*) from refresh_token where user_id = $1 and revoked_at is null", [userId]))[0].count);

test.describe("Paramètres du compte", () => {
  test("confidentialité et Biirbou : enregistrés à part du profil, champs inconnus refusés", async ({ request }) => {
    const user = await createUser(request);
    const patch = (data: unknown) => request.patch("/api/v1/users/me/settings", { headers: auth(user), data });

    const saved = await patch({ is_private: true, ai_inspiration: false });
    expect(saved.ok()).toBe(true);
    expect((await saved.json()).user).toMatchObject({ is_private: true, show_saved: false, ai_inspiration: false });
    expect((await patch({})).status()).toBe(400);
    expect((await patch({ display_name: "Pas ici" })).status()).toBe(400);
    expect((await request.patch("/api/v1/users/me/settings", { data: { is_private: false } })).status()).toBe(401);
  });

  test("changer de mot de passe : l'actuel est exigé, toutes les sessions sont fermées", async ({ request }) => {
    const user = await createUser(request);
    const change = (currentPassword: string, newPassword: string) =>
      request.put("/api/v1/users/me/password", { headers: auth(user), data: { currentPassword, newPassword } });
    expect(await openSessions(user.id)).toBeGreaterThan(0);

    const wrong = await change("pas-le-bon", "Nouveau-mdp-e2e-1");
    expect(wrong.status()).toBe(403);
    expect((await wrong.json()).error).toBe("INVALID_CREDENTIALS");
    expect((await change(PASSWORD, "court")).status()).toBe(400);
    expect((await change(PASSWORD, "Nouveau-mdp-e2e-1")).status()).toBe(204);
    expect(await openSessions(user.id)).toBe(0);

    const signIn = (password: string) => request.post("/api/v1/auth/login", { headers: ORIGIN, data: { email: user.email, password, remember: false } });
    expect((await signIn(PASSWORD)).status()).toBe(401);
    expect((await signIn("Nouveau-mdp-e2e-1")).status()).toBe(200);
  });

  test("me déconnecter partout : toutes les sessions révoquées", async ({ request }) => {
    const user = await createUser(request);
    await request.post("/api/v1/auth/login", { headers: ORIGIN, data: { email: user.email, password: PASSWORD, remember: true } });
    expect(await openSessions(user.id)).toBeGreaterThan(1);
    expect((await request.delete("/api/v1/users/me/sessions", { headers: auth(user) })).status()).toBe(204);
    expect(await openSessions(user.id)).toBe(0);
  });

  test("télécharger mes données : un fichier JSON sans empreinte du mot de passe", async ({ request }) => {
    const user = await createUser(request);
    await createPost(request, user);
    const response = await request.get("/api/v1/users/me/export", { headers: auth(user) });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-disposition"]).toMatch(/^attachment; filename="biirb-\d{4}-\d{2}-\d{2}\.json"$/);
    const text = await response.text();
    expect(text).not.toContain("password");
    const data = JSON.parse(text);
    expect(data.account).toMatchObject({ email: user.email, username: user.username });
    expect(data.stories).toHaveLength(1);
    expect(data).toHaveProperty("trips");
    expect((await request.get("/api/v1/users/me/export")).status()).toBe(401);
  });

  test("onglet Paramètres ouvert depuis le menu du compte, langue choisie ici et plus dans la Navbar", async ({ page, request }) => {
    await login(page, await createUser(request));
    await page.goto("/profile");
    await page.getByRole("button", { name: "Menu du compte" }).click();
    await page.getByRole("link", { name: "Paramètres" }).click();
    await expect(page.getByRole("tab", { name: "Paramètres" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Sécurité" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Télécharger mes données" })).toBeVisible();

    // Connecté : plus de bouton « FR ▾ » dans la Navbar, la langue se choisit ici (même page, en anglais).
    await expect(page.getByRole("button", { name: /Langue :/ })).toHaveCount(0);
    await page.getByLabel("Langue de l'interface").selectOption("en");
    await expect(page).toHaveURL((url) => url.pathname === "/en/profile" && url.searchParams.get("tab") === "settings");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
