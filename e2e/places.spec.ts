import { expect, test } from "@playwright/test";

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
  });
});
