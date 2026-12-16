import { expect, test } from "@playwright/test";
import { createUser, login } from "./support";

test.describe("Voyage de démonstration (#92)", () => {
  test("accueil : une journée du voyage d'exemple, comme dans le planning, mène à la démonstration @mobile", async ({ page }) => {
    await page.goto("/");
    const planning = page.getByRole("region", { name: "Votre planning en quelques minutes, sans payer" });
    const example = planning.getByRole("figure");
    await expect(example.getByRole("heading", { name: /Jour 2/ })).toBeVisible();
    await expect(example.getByRole("listitem")).toHaveCount(5);
    await expect(example.getByRole("listitem").first()).toContainText("Monastère des Hiéronymites");
    // Lecture seule : rien à ouvrir ni à modifier dans l'exemple.
    await expect(example.getByRole("button")).toHaveCount(0);

    await example.getByRole("link", { name: "Voir tout le voyage d'exemple" }).click();
    await expect(page.getByRole("heading", { name: "4 jours à Lisbonne et Sintra" })).toBeVisible();
  });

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

    // Alerte météo d'une activité en extérieur : « Adapter la journée » pose la question à Biirbou.
    await expect(page.getByText("Pluie prévue pendant cette activité en extérieur.")).toBeVisible();
    // Rien n'est vérifié en direct : dit clairement, comme dans le vrai planning (#74).
    await expect(page.getByText("Programme proposé par Biirbou : horaires, prix et accès à vérifier avant d'y aller.")).toBeVisible();
    await page.getByRole("button", { name: "Adapter la journée" }).click();
    await expect(page.getByText(/Remplacez la balade au bord du Tage par le MAAT/)).toBeVisible();

    await page.getByRole("button", { name: "Après le voyage" }).click();
    await expect(page.getByLabel(/Bilan du voyage, diapo 1 sur/)).toBeVisible();
    await expect(page.getByText("Ma carte du monde")).toBeVisible();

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
