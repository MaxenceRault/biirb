import { expect, test } from "@playwright/test";
import { auth, createTrip, createUser, day, expectNoHorizontalScroll, login } from "./support";

test.describe("Parcours dans l'interface", () => {
  test("accueil et Explorer s'affichent sans défilement horizontal @mobile", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.goto("/explore");
    await expectNoHorizontalScroll(page);
  });

  test("page d'un voyage : fresque, compte à rebours, planning avec heures de fin @mobile", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    const phases = page.getByRole("navigation", { name: "Étapes du voyage" });
    await expect(phases).toBeVisible();
    await expect(phases.getByText(/Départ dans \d+ jours/)).toBeVisible();
    // Faux Gemini : visite de 09:00 à 11:30.
    await expect(page.getByText("Visite du musée 1", { exact: true })).toBeVisible();
    await expect(page.getByText("11:30").first()).toBeVisible();
    // Activités de Biirbou : « à vérifier » écrit en clair, jamais seulement en infobulle (invisible sur mobile).
    await expect(page.getByText("Horaires, prix et accès à vérifier").first()).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test("vue Tableau : l'activité affiche son créneau", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    await page.getByRole("tab", { name: "Tableau" }).click();
    await expect(page.getByText("09:00 – 11:30").first()).toBeVisible();
  });

  test("verrouiller une activité : le cadenas s'anime au clic, jamais au chargement", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    await page.getByRole("button", { name: "Verrouiller l'activité Visite du musée 1" }).click();
    const unpin = page.getByRole("button", { name: "Déverrouiller l'activité Visite du musée 1" });
    await expect(unpin).toHaveAttribute("aria-pressed", "true");
    await expect(unpin.locator("svg")).toHaveClass(/animate-icon-shackle/);
    await page.reload();
    await expect(unpin).toHaveAttribute("aria-pressed", "true");
    await expect(unpin.locator("svg")).not.toHaveClass(/animate-icon-shackle/);
  });

  test("alerte météo sous une activité en extérieur ; « Adapter la journée » choisit la pluie", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user, { start: day(1), end: day(2) });
    // Météo simulée en mode test : pluie l'après-midi.
    const data = { day: day(1), startTime: "15:00", durationMinutes: 60, title: "Balade au jardin", description: "", category: "activity", outdoor: true };
    expect((await request.post(`/api/v1/trips/${tripId}/items`, { headers: auth(user), data })).status()).toBe(201);
    await login(page, user);
    // Horloge du navigateur contrôlée : on la fait avancer pour vieillir les prévisions affichées.
    await page.clock.install();
    await page.goto(`/planner/${tripId}`);
    await expect(page.getByText("Pluie prévue pendant cette activité en extérieur.")).toHaveCount(1);
    await expect(page.getByText(/mises à jour à \d{2}:\d{2}/).first()).toBeVisible();
    await page.getByRole("button", { name: "Adapter la journée" }).click();
    await expect(page.getByRole("button", { name: "Il pleut" })).toHaveAttribute("aria-pressed", "true");
    // Plus de 6 h après leur calcul (hors ligne, l'app garde les dernières) : signalées comme peut-être dépassées.
    await page.clock.fastForward("07:00:00");
    await expect(page.getByText(/peut-être dépassées/).first()).toBeVisible();
  });

  test("ajout d'une activité avec sa durée depuis le formulaire", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    await page.getByRole("button", { name: "Ajouter une activité" }).click();
    await page.locator("#item-time").fill("15:00");
    await page.locator("#item-duration").selectOption("90");
    await page.locator("#item-title").fill("Atelier azulejos");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Atelier azulejos", { exact: true })).toBeVisible();
    await expect(page.getByText("16:30").first()).toBeVisible();
  });

  test("hors ligne (#71) : actions en ligne désactivées et expliquées, planning et CSV restent", async ({ page, request, context }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    await expect(page.getByText("Visite du musée 1", { exact: true })).toBeVisible();

    await context.setOffline(true);
    await expect(page.getByRole("status").filter({ hasText: "Hors ligne" })).toBeVisible();
    await expect(page.getByText("Biirbou a besoin du réseau pour vous répondre")).toBeVisible();
    for (const name of ["Réimaginer", "Ajouter une activité"]) {
      await expect(page.getByRole("button", { name, exact: true })).toBeDisabled();
    }
    await page.getByRole("button", { name: "Exporter" }).click();
    await expect(page.getByRole("menuitem", { name: /^CSV/ })).toBeEnabled();
    await expect(page.getByRole("menuitem", { name: /^PDF/ }).first()).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Visite du musée 1", { exact: true })).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByRole("button", { name: "Ajouter une activité", exact: true })).toBeEnabled();
    await expect(page.getByRole("status").filter({ hasText: "Hors ligne" })).toBeHidden();
  });
});
