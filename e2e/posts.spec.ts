import { expect, test } from "@playwright/test";
import { auth, BODY, createPost, createUser, day, login, PHOTO, PLACES } from "./support";

// Récit avec n photos dans le texte (champ bodyPhotos répété : FormData).
function postWithBodyPhotos(count: number) {
  const form = new FormData();
  const fields = {
    title: `Récit photos ${count}`,
    photoAlt: "Une photo de test",
    shortDescription: "Résumé du récit de test.",
    destinationPlaceId: String(PLACES.lisbon),
    startDate: day(-20),
    endDate: day(-15),
    archetype: "city_break",
    body: JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Un récit illustré." }] },
        ...Array.from({ length: count }, (_, index) => ({ type: "image", attrs: { src: `upload:${index}`, alt: null } })),
      ],
    }),
  };
  Object.entries(fields).forEach(([name, value]) => form.set(name, value));
  form.set("photo", new Blob([PHOTO], { type: "image/jpeg" }), "photo.jpg");
  for (let index = 0; index < count; index++) form.append("bodyPhotos", new Blob([PHOTO], { type: "image/jpeg" }), "photo.jpg");
  return form;
}


test.describe("Récits", () => {
  test("publication : visible dans le fil et sur sa page", async ({ request, page }) => {
    const author = await createUser(request);
    const title = `Récit ${Date.now()}`;
    const post = await createPost(request, author, title);
    const feed = await (await request.get("/api/v1/posts")).json();
    expect(JSON.stringify(feed)).toContain(title);
    await page.goto(`/post/${post.slug}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  });

  test("publication refusée sans connexion, ou avec un fichier qui n'est pas une image", async ({ request }) => {
    const user = await createUser(request);
    expect((await request.post("/api/v1/posts", { multipart: { title: "x" } })).status()).toBe(401);
    const response = await request.post("/api/v1/posts", {
      headers: auth(user),
      multipart: {
        title: "Faux fichier",
        photo: { name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from("<script>alert(1)</script>") },
        photoAlt: "x",
        shortDescription: "x",
        body: BODY,
        destinationPlaceId: String(PLACES.lisbon),
        startDate: day(-20),
        endDate: day(-15),
        archetype: "city_break",
      },
    });
    expect(response.status()).toBe(400);
  });

  test("jusqu'à 10 photos dans le texte, pas 11", async ({ request }) => {
    const author = await createUser(request);
    expect((await request.post("/api/v1/posts", { headers: auth(author), multipart: postWithBodyPhotos(10) })).status()).toBe(201);
    expect((await request.post("/api/v1/posts", { headers: auth(author), multipart: postWithBodyPhotos(11) })).status()).toBe(400);
  });

  test("éditeur : une mise en page toute prête s'insère dans le texte", async ({ page, request }) => {
    const author = await createUser(request);
    await login(page, author);
    await page.goto("/post/new");
    await page.locator("#post-long-description").click();
    await page.getByLabel("Insérer une mise en page").selectOption("practical");
    const editor = page.locator("#post-long-description");
    await expect(editor.getByText("Infos pratiques", { exact: true })).toBeVisible();
    await expect(editor.getByText("Mon conseil :")).toBeVisible();
  });

  test("j'aime : idempotent, un seul like par compte", async ({ request }) => {
    const [author, reader] = [await createUser(request), await createUser(request)];
    const post = await createPost(request, author);
    expect((await request.put(`/api/v1/posts/${post.id}/like`, { headers: auth(reader) })).ok()).toBe(true);
    expect((await request.put(`/api/v1/posts/${post.id}/like`, { headers: auth(reader) })).ok()).toBe(true);
    const reactions = await (await request.get(`/api/v1/posts/${post.id}/reactions`, { headers: auth(reader) })).json();
    expect(reactions.likeCount ?? reactions.likes ?? reactions.like_count).toBe(1);
  });

  test("commentaire : publié puis lisible sans connexion", async ({ request }) => {
    const [author, reader] = [await createUser(request), await createUser(request)];
    const post = await createPost(request, author);
    const created = await request.post(`/api/v1/posts/${post.id}/comments`, { headers: auth(reader), data: { content: "Super récit, merci !" } });
    expect(created.status()).toBe(201);
    const comments = await (await request.get(`/api/v1/posts/${post.id}/comments`)).json();
    expect(JSON.stringify(comments)).toContain("Super récit, merci !");
  });

  test("seul l'auteur masque ou supprime son récit", async ({ request }) => {
    const [author, other] = [await createUser(request), await createUser(request)];
    const post = await createPost(request, author);
    expect((await request.delete(`/api/v1/posts/${post.id}`, { headers: auth(other) })).status()).toBeGreaterThanOrEqual(403);
    expect((await request.patch(`/api/v1/posts/${post.id}`, { headers: auth(author), data: { hidden: true } })).ok()).toBe(true);
    const feed = await (await request.get("/api/v1/posts")).json();
    expect(JSON.stringify(feed)).not.toContain(`"slug":"${post.slug}"`);
    expect((await request.delete(`/api/v1/posts/${post.id}`, { headers: auth(author) })).ok()).toBe(true);
  });
});
