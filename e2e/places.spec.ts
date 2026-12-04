import { expect, test } from "@playwright/test";
import { createPost, createUser, PLACES } from "./support";

test.describe("Recherche de lieux (GeoNames)", () => {
  test("noms en français, villes et régions", async ({ request }) => {
    const kyoto = await (await request.get("/api/v1/locations?q=kyoto")).json();
    expect(kyoto.places.some((place: { kind: string; country: string }) => place.kind === "city" && place.country === "JP")).toBe(true);
    const crete = await (await request.get(`/api/v1/locations?q=${encodeURIComponent("crète")}`)).json();
    expect(crete.places.some((place: { country: string }) => place.country === "GR")).toBe(true);
  });

  test("Israël n'est pas proposé", async ({ request }) => {
    const result = await (await request.get("/api/v1/locations?q=tel%20aviv")).json();
    expect(result.places.every((place: { country: string }) => place.country !== "IL")).toBe(true);
  });

  test("paramètre invalide : 400", async ({ request }) => {
    expect((await request.get("/api/v1/locations?q=a&inconnu=1")).status()).toBe(400);
  });

  test("page d'un pays", async ({ page }) => {
    const response = await page.goto("/tags?country=JP");
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe("/destinations/japon");
  });
});

test.describe("Pages destinations (#97)", () => {
  test("anciens liens /tags : 308 vers l'adresse propre ; adresse inconnue : 404", async ({ request }) => {
    const location = async (url: string) => {
      const response = await request.get(url, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      return response.headers().location;
    };
    expect(await location("/tags?country=JP")).toMatch(/\/destinations\/japon$/);
    expect(await location(`/tags?place=${PLACES.lisbon}`)).toMatch(/\/destinations\/portugal\/lisbonne$/);
    expect(await location(`/en/tags?place=${PLACES.kyoto}`)).toMatch(/\/en\/destinations\/japon\/kyoto$/);
    expect(await location("/tags?country=FR&city=Paris")).toMatch(/\/destinations\/france\/paris$/);

    expect((await request.get("/destinations/japon/pas-un-lieu")).status()).toBe(404);
    expect((await request.get("/destinations/JAPON")).status()).toBe(404);
    // Un lieu sous un autre pays que le sien n'existe pas.
    expect((await request.get("/destinations/france/kyoto")).status()).toBe(404);
  });

  test("assez de récits : indexée, titre et description propres, canonical et versions linguistiques, dans le plan du site", async ({ page, request }) => {
    const author = await createUser(request);
    for (let i = 0; i < 3; i++) await createPost(request, author);

    const response = await page.goto("/destinations/portugal/lisbonne");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Lisbonne : récits de voyage");
    await expect(page).toHaveTitle(/^Lisbonne : récits de voyage et itinéraires/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /récits de voyageurs sur Lisbonne .*planifier avec Biirbou/);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/destinations\/portugal\/lisbonne$/);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/destinations\/portugal\/lisbonne$/);

    await page.goto("/en/destinations/portugal/lisbonne");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Lisbon: travel stories");

    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/destinations/portugal/lisbonne</loc>");
    expect(sitemap).toContain("/en/destinations/portugal/lisbonne");
    expect(sitemap).not.toContain("/planner<");
    expect(sitemap).not.toContain("/destinations/islande<");
  });

  test("trop peu de récits : page visible mais noindex ; robots.txt écarte les pages privées", async ({ page, request }) => {
    const response = await page.goto("/destinations/islande");
    expect(response?.status()).toBe(200);
    await expect(page.getByText("Aucun récit pour ce lieu pour l'instant.")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /planner");
    expect(robots).toContain("Allow: /planner/demo");
    expect(robots).toMatch(/Sitemap: http:\/\/localhost:3100\/sitemap\.xml/);
  });
});
