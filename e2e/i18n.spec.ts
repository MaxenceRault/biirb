import { expect, test } from "@playwright/test";
import { auth, createUser, ORIGIN, PASSWORD, sql } from "./support";

const CRETE = { fr: "Crète", en: "Crete" };

test.describe("Langues (français, anglais)", () => {
  test("le français reste sans préfixe, l'anglais sous /en", async ({ page }) => {
    await page.goto("/explore");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");

    await page.goto("/en/explore");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("link", { name: "Explore", exact: true }).first()).toBeVisible();

    // /fr/… n'est jamais une adresse publique : renvoyé vers la version sans préfixe.
    await page.goto("/fr/explore");
    expect(new URL(page.url()).pathname).toBe("/explore");
  });

  test("le sélecteur garde la page et ses paramètres", async ({ page }) => {
    await page.goto("/explore?q=lisbonne");
    await page.getByRole("button", { name: /Langue : Français/ }).click();
    await page.getByRole("button", { name: "English" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/en/explore" && url.search === "?q=lisbonne");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await page.getByRole("button", { name: /Language: English/ }).click();
    await page.getByRole("button", { name: "Français" }).click();
    // Chemin exact : « /en/explore?q=… » finit aussi par « /explore?q=… ».
    await expect(page).toHaveURL((url) => url.pathname === "/explore" && url.search === "?q=lisbonne");
  });

  test("noms de lieux dans la langue de la page (en-tête de l'API)", async ({ request }) => {
    for (const locale of ["fr", "en"] as const) {
      const response = await request.get(`/api/v1/locations?q=${encodeURIComponent("crète")}`, { headers: { "x-biirb-locale": locale } });
      const { places } = await response.json();
      expect(places.some((place: { name: string; country: string }) => place.country === "GR" && place.name === CRETE[locale])).toBe(true);
    }
    // Langue inconnue : français.
    const { places } = await (await request.get("/api/v1/locations?q=crete", { headers: { "x-biirb-locale": "de" } })).json();
    expect(places.some((place: { name: string; country: string }) => place.country === "GR" && place.name === CRETE.fr)).toBe(true);
  });

  test("langue du compte : inscription, puis sélecteur", async ({ request }) => {
    const email = `e2e-en-${Date.now()}@example.com`;
    const created = await request.post("/api/v1/auth/register", {
      headers: ORIGIN,
      data: { name: "English Traveller", email, password: PASSWORD, acceptTerms: true, locale: "en" },
    });
    expect(created.status()).toBe(201);
    const { user } = await created.json();
    expect((await sql<{ locale: string }>("select locale from users where id = $1", [user.id]))[0].locale).toBe("en");

    const other = await createUser(request);
    expect((await sql<{ locale: string }>("select locale from users where id = $1", [other.id]))[0].locale).toBe("fr");
    expect((await request.put("/api/v1/users/me/locale", { headers: auth(other), data: { locale: "en" } })).status()).toBe(204);
    expect((await sql<{ locale: string }>("select locale from users where id = $1", [other.id]))[0].locale).toBe("en");

    // Langue inconnue ou champ en trop : refusés ; sans token : 401.
    expect((await request.put("/api/v1/users/me/locale", { headers: auth(other), data: { locale: "de" } })).status()).toBe(400);
    expect((await request.put("/api/v1/users/me/locale", { headers: auth(other), data: { locale: "en", x: 1 } })).status()).toBe(400);
    expect((await request.put("/api/v1/users/me/locale", { data: { locale: "en" } })).status()).toBe(401);
  });
});

test.describe("Types de récit en anglais", () => {
  test("libellé anglais saisi par l'admin, français sinon", async ({ request, page }) => {
    const admin = await createUser(request, { admin: true });
    const suffix = Date.now().toString(36).replace(/[^a-z]/g, "");
    const label = `Voyage lent ${suffix}`;
    const labelEn = `Slow trip ${suffix}`;
    const created = await request.post("/api/v1/admin/archetypes", { headers: auth(admin), data: { label, labelEn } });
    expect(created.status()).toBe(201);
    const { archetype } = await created.json();

    const listed = await (await request.get("/api/v1/admin/archetypes", { headers: auth(admin) })).json();
    expect(listed.archetypes.find((row: { id: number }) => row.id === archetype.id)).toMatchObject({ label, label_en: labelEn });

    await page.goto("/en/explore");
    await expect(page.getByText(labelEn).first()).toBeAttached();
    await page.goto("/explore");
    await expect(page.getByText(label).first()).toBeAttached();

    // Traduction effacée : le libellé français s'affiche aussi en anglais.
    expect((await request.patch(`/api/v1/admin/archetypes/${archetype.id}`, { headers: auth(admin), data: { labelEn: "" } })).status()).toBe(200);
    await page.goto("/en/explore");
    await expect(page.getByText(label).first()).toBeAttached();
    await request.patch(`/api/v1/admin/archetypes/${archetype.id}`, { headers: auth(admin), data: { isActive: false } });
  });
});
