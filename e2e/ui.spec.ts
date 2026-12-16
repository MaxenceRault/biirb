import { expect, test } from "@playwright/test";
import { auth, createPost, createTrip, createUser, day, expectNoHorizontalScroll, login, sql } from "./support";

test.describe("Parcours dans l'interface", () => {
  test("accueil et Explorer s'affichent sans défilement horizontal @mobile", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.goto("/explore");
    await expectNoHorizontalScroll(page);
  });

  test("accueil : l'import est proposé aux voyages déjà organisés, pas de compteur sous 3 récits", async ({ page, request }) => {
    // Deux récits en Islande : la destination remonte dans la liste, mais « 2 récits » montrerait surtout le peu de récits.
    const user = await createUser(request);
    for (const title of ["Récit de test en Islande", "Second récit de test en Islande"]) {
      const post = await createPost(request, user, title);
      await sql("update post set destination_country_code = 'IS' where id = $1", [post.id]);
    }

    await page.goto("/");
    // Visiteur : l'import est dans le formulaire de création, après l'inscription.
    await expect(page.getByRole("link", { name: /Voyage déjà organisé \? Importez-le/ })).toHaveAttribute("href", /view=register.*next=%2Fplanner%3Fnew%3D1/);
    await expect(page.getByText(/Bientôt/)).toHaveCount(0);

    const destinations = page.getByRole("navigation", { name: "Déjà racontées par des voyageurs" });
    await expect(destinations.getByRole("link", { name: "Islande", exact: true })).toBeVisible();
    for (const count of await destinations.getByText(/\d+ récits?/).allTextContents()) {
      expect(Number.parseInt(count, 10)).toBeGreaterThanOrEqual(3);
    }
  });

  test("accueil, pub « voyage déjà organisé » : l'import devient l'action principale", async ({ page }) => {
    await page.goto("/?angle=organized");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Votre voyage est déjà organisé ? Importez-le tel quel.");
    const hero = page.getByRole("region", { name: "Bienvenue sur Biirb" });
    await expect(hero.getByRole("link", { name: "Importer mon voyage gratuitement" })).toHaveAttribute("href", /view=register.*next=%2Fplanner%3Fnew%3D1/);
    // Pas de lien d'import en double sous les boutons.
    await expect(hero.getByRole("link", { name: /Voyage déjà organisé/ })).toHaveCount(0);
    // Bloc mis en avant juste après le bandeau : la journée d'exemple.
    await expect(page.locator("main section h2").first()).toHaveText("Votre planning en quelques minutes, sans payer");
  });

  test("accueil connecté : les récits restent, la présentation de Biirb disparaît", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Un voyage, un pass, toute la bande en profite." })).toBeVisible();
    await expect(page.getByText("Gratuit, sans carte bancaire.")).toBeVisible();

    const user = await createUser(request);
    await login(page, user);
    await page.getByRole("dialog").getByRole("button", { name: "Passer la visite" }).click();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Partez sur les traces de ceux qui y sont allés" })).toBeVisible();
    for (const title of ["Votre planning en quelques minutes, sans payer", "Biirbou, votre copilote jusqu'au retour", "Un voyage, un pass, toute la bande en profite."]) {
      await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
    }
    await expect(page.getByText("Gratuit, sans carte bancaire.")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Blocs de la page" })).toHaveCount(0);
  });

  test("accueil sur téléphone : les récits avant les puces de navigation @mobile", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "ordre propre au téléphone");
    await page.goto("/");
    const recent = await page.getByRole("heading", { name: "Récits récents" }).boundingBox();
    const archetypes = await page.getByRole("heading", { name: "Explorer par envie" }).boundingBox();
    expect(recent!.y).toBeLessThan(archetypes!.y);
  });

  test("barre d'onglets du bas sur téléphone, toujours visible, sans cacher le bas de la page @mobile", async ({ page, request }, testInfo) => {
    const tabs = page.getByRole("navigation", { name: "Onglets" });
    await page.goto("/");
    if (testInfo.project.name !== "mobile") {
      await expect(tabs).toBeHidden();
      return;
    }
    await expect(tabs.getByRole("link")).toHaveText(["Accueil", "Explorer", "Planifier", "Connexion"]);
    // Visiteur : « + Voyage » passe par l'inscription, puis revient au formulaire de création.
    await expect(tabs.getByRole("link", { name: "Planifier un voyage" })).toHaveAttribute("href", /view=register.*next=%2Fplanner%3Fnew%3D1/);
    await expect(tabs.getByRole("link", { name: "Accueil" })).toHaveAttribute("aria-current", "page");

    await tabs.getByRole("link", { name: "Explorer" }).click();
    await page.waitForURL((url) => url.pathname === "/explore");
    await expect(tabs.getByRole("link", { name: "Explorer" })).toHaveAttribute("aria-current", "page");

    // Tout en bas d'une page sans chargement infini, le pied de page reste au-dessus de la barre.
    await page.goto("/legal/notice");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(tabs).toBeInViewport();
    await expect
      .poll(async () => {
        const footer = await page.getByRole("contentinfo").boundingBox();
        const bar = await tabs.boundingBox();
        return footer!.y + footer!.height - bar!.y;
      })
      .toBeLessThanOrEqual(1);

    // La loupe de la barre du haut ouvre la recherche (plus de menu burger).
    await page.getByRole("button", { name: "Ouvrir la recherche" }).click();
    await expect(page.getByRole("searchbox")).toBeFocused();
    await page.getByRole("searchbox").fill("Lisbonne");
    await page.getByRole("searchbox").press("Enter");
    await page.waitForURL((url) => url.pathname === "/explore" && url.searchParams.get("q") === "Lisbonne");

    const user = await createUser(request);
    await createTrip(request, user);
    await login(page, user);
    await page.getByRole("dialog").getByRole("button", { name: "Passer la visite" }).click();
    await page.goto("/");
    await expect(tabs.getByRole("link")).toHaveText(["Accueil", "Explorer", "Planifier", "Mes voyages", "Profil"]);
    // « + Voyage » : le formulaire de création, ouvert en haut de la page, même avec des voyages.
    await tabs.getByRole("link", { name: "Planifier un voyage" }).click();
    await page.waitForURL((url) => url.pathname === "/planner" && url.searchParams.get("new") === "1");
    // Carte « Nouveau voyage » en haut de la page, ouverte d'office : le formulaire est là, sans défiler.
    await expect(page.getByRole("button", { name: /Nouveau voyage/ })).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#trip-travelers")).toBeInViewport();
    await expect(tabs.getByRole("link", { name: "Mes voyages" })).toHaveAttribute("aria-current", "page");
    // « Mes voyages » avec déjà un voyage : carte « Nouveau voyage » repliée en haut, dépliée d'un toucher.
    await tabs.getByRole("link", { name: "Mes voyages" }).click();
    await page.waitForURL((url) => url.pathname === "/planner" && !url.searchParams.has("new"));
    const createCard = page.getByRole("button", { name: /Nouveau voyage/ });
    await expect(createCard).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#trip-travelers")).toBeHidden();
    await createCard.click();
    await expect(page.locator("#trip-travelers")).toBeVisible();
    await tabs.getByRole("link", { name: "Profil" }).click();
    await page.waitForURL((url) => url.pathname === "/profile");
    await expect(tabs.getByRole("link", { name: "Profil" })).toHaveAttribute("aria-current", "page");

    // Plus d'avatar en haut sur téléphone : le menu du compte est le « ⋯ » de la page Profil.
    await page.getByRole("button", { name: "Menu du compte" }).click();
    await expect(page.getByRole("link", { name: "Paramètres" })).toBeVisible();
    // Support en haut sur téléphone, plus dans ce menu.
    await expect(page.getByRole("link", { name: "Support" })).toHaveCount(1);
    await expect(page.getByRole("banner").getByRole("link", { name: "Support" })).toBeVisible();
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    await expect(tabs.getByRole("link", { name: "Connexion" })).toBeVisible();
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

  test("planning simple : tous les jours d'un coup, puis un jour en détail @mobile", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    await page.getByRole("button", { name: "Simple", exact: true }).click();
    for (const number of [1, 2, 3]) await expect(page.getByText(`Visite du musée ${number}`, { exact: true })).toBeVisible();
    await expect(page.getByText("Programme proposé par Biirbou : horaires, prix et accès à vérifier avant d'y aller.")).toBeVisible();
    await expectNoHorizontalScroll(page);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/simple-${test.info().project.name}.png`, fullPage: true });
    await page.getByRole("button", { name: "Voir le jour 2 en détail" }).click();
    await expect(page.getByRole("button", { name: "Détaillé", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Visite du musée 2", { exact: true })).toBeVisible();
    await expect(page.getByText("Visite du musée 1", { exact: true })).toHaveCount(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/detail-${test.info().project.name}.png`, fullPage: true });
  });

  test("vue Tableau : l'activité affiche son créneau", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    await page.getByRole("tab", { name: "Tableau" }).click();
    await expect(page.getByText("09:00 – 11:30").first()).toBeVisible();
  });

  test("onglets au clavier : flèches et Fin changent de vue, un seul onglet atteint par Tab", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    const views = page.getByRole("tablist", { name: "Vue du voyage" });
    const planning = views.getByRole("tab", { name: "Planning" });
    await expect(planning).toHaveAttribute("aria-selected", "true");
    await expect(views.getByRole("tab", { name: "Tableau" })).toHaveAttribute("tabindex", "-1");
    await planning.focus();
    await page.keyboard.press("ArrowRight");
    await expect(views.getByRole("tab", { name: "Tableau" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("09:00 – 11:30").first()).toBeVisible();
    await page.keyboard.press("End");
    await expect(views.getByRole("tab", { name: "Dépenses" })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(planning).toHaveAttribute("aria-selected", "true");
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

  test("partage du voyage dans une fenêtre : ouverte par « Partager », fermée par Échap", async ({ page, request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await login(page, user);
    await page.goto(`/planner/${tripId}`);
    await page.getByRole("button", { name: "Partager" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Partager le voyage" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("list", { name: "Membres du voyage" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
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

  test("session coupée sans déconnexion : reconnexion demandée en ligne, voyage toujours lisible hors ligne", async ({ page, request, context }) => {
    const { sql } = await import("./support");
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await page.goto("/login");
    await page.getByRole("checkbox").first().check();
    await login(page, user, { stay: true });
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.goto(`/planner/${tripId}`);
    await expect(page.getByText("Visite du musée 1", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Visite du musée 1", { exact: true })).toBeVisible();

    await sql("update refresh_token set revoked_at = now() - interval '1 hour' where user_id = $1", [user.id]);
    await page.goto(`/planner/${tripId}`);
    await page.waitForURL(/\/login/);
    await context.setOffline(true);
    await page.goto(`/planner/${tripId}`);
    await expect(page.getByText("Visite du musée 1", { exact: true })).toBeVisible();
    await context.setOffline(false);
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

  test("hors ligne (PWA) : un voyage ouvert par un lien de l'app se recharge sans réseau", async ({ page, request, context }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await page.goto("/login");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.getByRole("checkbox", { name: "Rester connecté sur cet appareil" }).check();
    await login(page, user, { stay: true });
    await page.goto("/planner");

    // Navigation de Next (jamais un chargement complet) : la page n'arrive pas d'elle-même dans le cache.
    await page.locator(`a[href="/planner/${tripId}"]`).first().click();
    await expect(page.getByText("Visite du musée 1", { exact: true })).toBeVisible();
    await expect
      .poll(() => page.evaluate((path) => caches.match(path, { cacheName: "brb-pages" }).then(Boolean), `/planner/${tripId}`))
      .toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText("Visite du musée 1", { exact: true })).toBeVisible();
  });
});
