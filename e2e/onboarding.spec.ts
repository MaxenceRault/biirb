import { expect, test, type APIRequestContext } from "@playwright/test";
import { auth, BODY, createTrip, createUser, day, login, PASSWORD, PHOTO, PLACES, sql, type TestUser } from "./support";

const PROFILE = "/api/v1/users/me/travel-profile";

// Récit à Kyoto (aucun autre test n'en publie) : « Pour vous » le retrouve parmi les 6 premiers.
async function createKyotoPost(request: APIRequestContext, user: TestUser) {
  const response = await request.post("/api/v1/posts", {
    headers: auth(user),
    multipart: {
      title: "Récit de test à Kyoto",
      photo: { name: "photo.jpg", mimeType: "image/jpeg", buffer: PHOTO },
      photoAlt: "Une photo de test",
      shortDescription: "Résumé du récit de test.",
      body: BODY,
      destinationPlaceId: String(PLACES.kyoto),
      startDate: day(-20),
      endDate: day(-15),
      archetype: "city_break",
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as { id: number };
}

test.describe("Parcours d'accueil (#91)", () => {
  test("envies enregistrées puis relues ; modifiables ensuite", async ({ request }) => {
    const user = await createUser(request);
    const empty = await (await request.get(PROFILE, { headers: auth(user) })).json();
    expect(empty.profile).toBeNull();
    expect(empty.archetypes.map(({ slug }: { slug: string }) => slug)).toContain("city_break");

    const saved = await request.put(PROFILE, {
      headers: auth(user),
      data: { interests: ["city_break"], placeIds: [PLACES.kyoto, PLACES.lisbon], style: { pace: -1, budget: 2 } },
    });
    expect(saved.status()).toBe(200);
    const { profile } = await saved.json();
    expect(profile.interests).toEqual([expect.objectContaining({ slug: "city_break" })]);
    expect(profile.places.map(({ id }: { id: number }) => id)).toEqual([PLACES.kyoto, PLACES.lisbon]);
    expect(profile.style).toEqual({ pace: -1, budget: 2 });

    // Style relu par le planificateur (valeurs de départ des curseurs).
    expect((await (await request.get(PROFILE, { headers: auth(user) })).json()).profile).toEqual(profile);

    await request.put(PROFILE, { headers: auth(user), data: { interests: [], placeIds: [PLACES.porto], style: {} } });
    const changed = (await (await request.get(PROFILE, { headers: auth(user) })).json()).profile;
    expect(changed).toMatchObject({ interests: [], style: {} });
    expect(changed.places.map(({ id }: { id: number }) => id)).toEqual([PLACES.porto]);
  });

  test("entrées invalides refusées : type inconnu, lieu inconnu, champ inconnu, style hors limites, sans connexion", async ({ request }) => {
    const user = await createUser(request);
    const put = (data: unknown, headers = auth(user)) => request.put(PROFILE, { headers, data });
    const base = { interests: [], placeIds: [], style: {} };
    expect((await put({ ...base, interests: ["pas_un_type"] })).status()).toBe(400);
    expect((await put({ ...base, placeIds: [999_999_999] })).status()).toBe(400);
    expect((await put({ ...base, role: "admin" })).status()).toBe(400);
    expect((await put({ ...base, style: { pace: 3 } })).status()).toBe(400);
    expect((await put({ ...base, placeIds: [1, 2, 3, 4, 5, 6] })).status()).toBe(400);
    expect((await request.put(PROFILE, { data: base })).status()).toBe(401);
    expect((await request.get(PROFILE)).status()).toBe(401);
    expect(await sql("select 1 from user_travel_profile where user_id = $1", [user.id])).toHaveLength(0);
  });

  test("« Pour vous » : récits des destinations préférées, jamais les siens ni les masqués", async ({ request }) => {
    const [author, reader] = [await createUser(request), await createUser(request)];
    const forYou = async (user: TestUser) => (await request.get("/api/v1/users/me/for-you", { headers: auth(user) })).json();
    expect(await forYou(reader)).toEqual({ posts: [], onboardingDone: false });

    const post = await createKyotoPost(request, author);
    await request.put(PROFILE, { headers: auth(reader), data: { interests: [], placeIds: [PLACES.kyoto], style: {} } });
    const ids = async (user: TestUser) => (await forYou(user)).posts.map(({ id }: { id: number }) => id);
    expect(await ids(reader)).toContain(post.id);

    await request.put(PROFILE, { headers: auth(author), data: { interests: [], placeIds: [PLACES.kyoto], style: {} } });
    expect(await ids(author)).not.toContain(post.id);

    await request.patch(`/api/v1/posts/${post.id}`, { headers: auth(author), data: { hidden: true } });
    expect(await ids(reader)).not.toContain(post.id);
    expect((await request.get("/api/v1/users/me/for-you")).status()).toBe(401);
  });

  test("centres d'intérêt envoyés à Biirbou : le voyage se crée toujours", async ({ request }) => {
    const user = await createUser(request);
    await request.put(PROFILE, { headers: auth(user), data: { interests: ["city_break"], placeIds: [], style: {} } });
    await createTrip(request, user);
  });

  test("état du parcours : pas fait à l'inscription, fait en enregistrant ses envies ou en passant", async ({ request }) => {
    const [saver, skipper] = [await createUser(request), await createUser(request)];
    const done = async (user: TestUser) => (await (await request.get("/api/v1/users/me/onboarding", { headers: auth(user) })).json()).done;
    expect(await done(saver)).toBe(false);
    await request.put(PROFILE, { headers: auth(saver), data: { interests: [], placeIds: [], style: { pace: 1 } } });
    expect(await done(saver)).toBe(true);

    expect((await request.post("/api/v1/users/me/onboarding", { headers: auth(skipper) })).status()).toBe(204);
    expect(await done(skipper)).toBe(true);
    // Passer n'enregistre aucune envie.
    expect(await sql("select 1 from user_travel_profile where user_id = $1", [skipper.id])).toHaveLength(0);
    expect((await request.post("/api/v1/users/me/onboarding")).status()).toBe(401);
    expect((await request.get("/api/v1/users/me/onboarding")).status()).toBe(401);
  });

  test("connexion : visite guidée proposée tant qu'elle n'est ni faite ni passée, puis plus jamais", async ({ page, request }) => {
    const user = await createUser(request);
    await page.goto("/login?next=%2Fplanner");
    await page.locator("#login-email").fill(user.email);
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL((url) => url.pathname === "/explore");
    await expect(page.getByRole("dialog", { name: "Bienvenue sur Biirb !" })).toBeVisible();

    await request.post("/api/v1/users/me/onboarding", { headers: auth(user) });
    await page.goto("/login?next=%2Fplanner");
    await page.locator("#login-email").fill(user.email);
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL((url) => url.pathname === "/planner");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("inscription → visite guidée ; « Passer la visite » la marque faite @mobile", async ({ page }) => {
    const email = `e2e-onboarding-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
    await page.goto("/login?view=register");
    await page.locator("#register-name").fill("Nouvelle Voyageuse");
    await page.locator("#register-email").fill(email);
    await page.locator("#register-password").fill(PASSWORD);
    await page.locator("#register-confirm-password").fill(PASSWORD);
    await page.locator('input[name="acceptTerms"]').check();
    await page.locator('form button[type="submit"]').click();

    const tour = page.getByRole("dialog", { name: "Bienvenue sur Biirb !" });
    await expect(tour).toBeVisible();
    await tour.getByRole("button", { name: "Passer la visite" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect
      .poll(async () => (await sql<{ onboarding_done: boolean }>("select onboarding_done from users where email = $1", [email]))[0].onboarding_done)
      .toBe(true);
  });

  test("visite guidée sur téléphone : la recherche est montrée dans le menu, sans attente @mobile", async ({ page, request }) => {
    const user = await createUser(request);
    await login(page, user);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Bienvenue sur Biirb !" })).toBeVisible();
    await dialog.getByRole("button", { name: "Suivant" }).click();
    // Barre de recherche cachée sur petit écran : la bulle vient tout de suite (avant : 4 s d'attente).
    await expect(dialog.getByRole("heading", { name: "Cherchez une destination" })).toBeVisible({ timeout: 2_000 });
  });

  test("visite guidée : page assombrie, éléments expliqués un à un à travers Explorer, le planificateur et la démo", async ({ page, request }) => {
    const user = await createUser(request);
    await createKyotoPost(request, user);
    await createTrip(request, user);
    await login(page, user);
    await page.waitForURL((url) => url.pathname === "/explore");

    const dialog = page.getByRole("dialog");
    const steps: [string, string][] = [
      ["Bienvenue sur Biirb !", "/explore"],
      ["Cherchez une destination", "/explore"],
      ["Les récits des voyageurs", "/explore"],
      ["Créez votre voyage", "/planner"],
      ["Votre programme", "/planner/demo"],
      ["Avant, pendant, après", "/planner/demo"],
      ["Votre copilote", "/planner/demo"],
      ["Vos notifications", "/planner/demo"],
      ["Revoir la visite", "/planner/demo"],
    ];
    for (const [index, [title, path]] of steps.entries()) {
      await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(dialog).toContainText(`${index + 1} sur 10`);
      // Même avec un voyage déjà créé, la carte « Nouveau voyage » est ouverte : l'import dont parle la bulle est visible.
      if (title === "Créez votre voyage") {
        await expect(page.getByRole("button", { name: /Nouveau voyage/ })).toHaveAttribute("aria-expanded", "true");
        await expect(page.getByRole("button", { name: /importer un document/ })).toBeVisible();
      }
      // Étape interactive : la démo de Biirbou éclairée reste utilisable (questions et réponses), le reste est bloqué.
      if (title === "Votre copilote") {
        await page.getByRole("button", { name: "Et s'il pleut le jour 2 ?" }).click();
        await expect(page.getByText(/^Pas de souci : le monastère des Hiéronymites est couvert/)).toBeVisible();
      }
      await dialog.getByRole("button", { name: "Suivant" }).click();
    }
    // Retour en arrière possible, puis fin : envies à personnaliser.
    await expect(dialog.getByRole("heading", { name: "À vous de jouer !" })).toBeVisible();
    await dialog.getByRole("button", { name: "Précédent" }).click();
    await expect(dialog.getByRole("heading", { name: "Revoir la visite" })).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await dialog.getByRole("button", { name: "Personnaliser mes envies" }).click();
    await page.waitForURL((url) => url.pathname === "/welcome");
    await expect(page.getByRole("heading", { name: "Qu'est-ce qui vous attire ?" })).toBeVisible();
    expect((await (await request.get("/api/v1/users/me/onboarding", { headers: auth(user) })).json()).done).toBe(true);
  });

  test("parcours rempli : type choisi, suggestions, puis envies relues depuis le profil", async ({ page, request }) => {
    const user = await createUser(request);
    await login(page, user);

    // Parcours jamais fait : Explorer invite à personnaliser.
    await page.goto("/explore");
    await page.getByRole("link", { name: "Personnaliser" }).click();
    await page.waitForURL((url) => url.pathname === "/welcome");
    // Une question par écran, avec barre de progression.
    await expect(page.getByRole("heading", { name: "Qu'est-ce qui vous attire ?" })).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Question 1 sur 3" })).toBeVisible();
    await page.getByRole("button", { name: /City break/i }).first().click();
    await expect(page.getByText("1 choisi")).toBeVisible();
    await page.getByRole("button", { name: "Suivant" }).click();

    await expect(page.getByRole("heading", { name: "Où rêvez-vous d'aller ?" })).toBeVisible();
    await page.locator("#welcome-places").fill("Lisbonne");
    await page.getByRole("option", { name: /^Lisbonne/ }).first().click();
    // Retour puis Suivant : les réponses sont gardées d'une étape à l'autre.
    await page.getByRole("button", { name: "Retour" }).click();
    await expect(page.getByRole("button", { name: /City break/i }).first()).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Suivant" }).click();
    await expect(page.getByRole("button", { name: /Retirer Lisbonne/ })).toBeVisible();
    await page.getByRole("button", { name: "Suivant" }).click();

    await expect(page.getByRole("progressbar", { name: "Question 3 sur 3" })).toBeVisible();
    await page.locator("#trip-preference-pace").fill("-2");
    await page.getByRole("button", { name: "Terminer" }).click();
    await expect(page.getByRole("heading", { name: "C'est noté !" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Vos envies" })).toContainText("Lisbonne");
    await expect(page.getByRole("link", { name: /Créer mon voyage avec Biirbou/ })).toBeVisible();
    const saved = (await (await request.get(PROFILE, { headers: auth(user) })).json()).profile;
    expect(saved.places.map(({ id }: { id: number }) => id)).toEqual([PLACES.lisbon]);

    // « Refaire le tutoriel » depuis la Navbar, sur n'importe quelle page ; Échap la quitte sans changer de page.
    await page.goto("/planner");
    await page.getByRole("button", { name: "Refaire le tutoriel" }).click();
    await expect(page.getByRole("dialog", { name: "Bienvenue sur Biirb !" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect((await (await request.get(PROFILE, { headers: auth(user) })).json()).profile.style).toEqual({ pace: -2 });
  });
});
