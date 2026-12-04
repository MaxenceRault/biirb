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

  test("connexion : parcours proposé tant qu'il n'est ni fait ni passé, puis plus jamais", async ({ page, request }) => {
    const user = await createUser(request);
    await page.goto("/login?next=%2Fplanner");
    await page.locator("#login-email").fill(user.email);
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL((url) => url.pathname === "/welcome" && url.searchParams.get("next") === "/planner");

    await request.post("/api/v1/users/me/onboarding", { headers: auth(user) });
    await page.goto("/login?next=%2Fplanner");
    await page.locator("#login-email").fill(user.email);
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL((url) => url.pathname === "/planner");
  });

  test("inscription → parcours d'accueil ; « Passer » le marque fait @mobile", async ({ page }) => {
    const email = `e2e-onboarding-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
    await page.goto("/login?view=register");
    await page.locator("#register-name").fill("Nouvelle Voyageuse");
    await page.locator("#register-email").fill(email);
    await page.locator("#register-password").fill(PASSWORD);
    await page.locator("#register-confirm-password").fill(PASSWORD);
    await page.locator('input[name="acceptTerms"]').check();
    await page.locator('form button[type="submit"]').click();

    await page.waitForURL((url) => url.pathname === "/welcome");
    await expect(page.getByRole("heading", { name: "Comment aimez-vous voyager ?" })).toBeVisible();
    await page.getByRole("button", { name: "Passer" }).click();
    await page.waitForURL((url) => url.pathname === "/explore");

    const [row] = await sql<{ onboarding_done: boolean }>("select onboarding_done from users where email = $1", [email]);
    expect(row.onboarding_done).toBe(true);
  });

  test("parcours rempli : type choisi, suggestions, puis envies relues depuis le profil", async ({ page, request }) => {
    const user = await createUser(request);
    await login(page, user);

    // Parcours jamais fait : Explorer invite à personnaliser.
    await page.goto("/explore");
    await page.getByRole("link", { name: "Personnaliser" }).click();
    await page.waitForURL((url) => url.pathname === "/welcome");
    const chip = page.getByRole("button", { name: /City break/i }).first();
    await chip.click();
    await page.locator("#trip-preference-pace").fill("-2");
    await page.getByRole("button", { name: "C'est parti" }).click();
    await expect(page.getByRole("heading", { name: "C'est noté !" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Créer mon voyage avec Biirbou" })).toBeVisible();

    // « Refaire le tutoriel » depuis le profil : envies relues.
    await page.goto("/profile");
    await page.getByRole("button", { name: "Modifier le profil" }).click();
    await page.getByRole("link", { name: "Refaire le tutoriel" }).click();
    await page.waitForURL((url) => url.pathname === "/welcome");
    await expect(page.locator("#trip-preference-pace")).toHaveValue("-2");
    expect((await (await request.get(PROFILE, { headers: auth(user) })).json()).profile.style).toEqual({ pace: -2 });
  });
});
