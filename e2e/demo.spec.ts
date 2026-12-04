import { expect, test } from "@playwright/test";
import { createUser, login } from "./support";

test.describe("Voyage de démonstration (#92)", () => {
  test("visiteur : programme, budget, Biirbou pré-enregistré ; aucun appel à l'API @mobile", async ({ page }) => {
    const apiCalls: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/v1/trips")) apiCalls.push(request.url());
    });

    await page.goto("/planner/demo");
    await expect(page.getByRole("heading", { name: "4 jours à Lisbonne et Sintra" })).toBeVisible();
    await expect(page.getByText("Voyage d'exemple, en lecture seule")).toBeVisible();
    await expect(page.getByText("Palais de Pena et son parc")).toBeVisible();
    await expect(page.getByText(/1\s100\s€/)).toBeVisible();

    await page.getByRole("button", { name: "Tu peux ajouter un coucher de soleil le jour 1 ?" }).click();
    await expect(page.getByText(/Le miradouro da Senhora do Monte est à 15 minutes/)).toBeVisible();
    await page.getByRole("button", { name: "Accepter" }).click();
    await expect(page.getByText("Ajouté au programme")).toBeVisible();
    // L'activité acceptée apparaît dans le programme du jour 1, marquée Biirbou.
    await expect(page.getByRole("listitem").filter({ hasText: "Ajouté avec Biirbou" })).toContainText("Coucher de soleil au miradouro da Senhora do Monte");

    await page.getByRole("button", { name: "Tableau" }).click();
    await expect(page.getByText("Monastère des Hiéronymites").first()).toBeVisible();

    // Rien de modifiable : aucun bouton d'édition, aucun appel aux voyages.
    await expect(page.getByRole("button", { name: /Ajouter une activité|Supprimer|Réimaginer/ })).toHaveCount(0);
    expect(apiCalls).toEqual([]);
  });

  test("« Créer le mien » : visiteur renvoyé à la connexion ; connecté, formulaire prérempli", async ({ page, request }) => {
    await page.goto("/planner/demo");
    await page.getByRole("link", { name: "Créer le mien" }).click();
    await page.waitForURL((url) => url.pathname === "/login" && url.searchParams.get("next") === "/planner?demo=1");

    await login(page, await createUser(request));
    await page.goto("/planner/demo");
    await page.getByRole("link", { name: "Créer le mien" }).click();
    await page.waitForURL((url) => url.pathname === "/planner" && url.searchParams.get("demo") === "1");
    await expect(page.getByText(/Exemple repris : Lisbonne/)).toBeVisible();
    await expect(page.locator("#trip-archetype")).toHaveValue("city_break");
    await expect(page.locator("#trip-travelers")).toHaveValue("2");
  });

  test("en anglais : même démo traduite", async ({ page }) => {
    await page.goto("/en/planner/demo");
    await expect(page.getByRole("heading", { name: "4 days in Lisbon and Sintra" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create mine" })).toBeVisible();
  });
});
