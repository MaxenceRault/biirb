import { expect, test, type APIRequestContext } from "@playwright/test";
import { auth, createUser, day, PHOTO, PLACES, type TestUser } from "./support";

const BODY = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Un récit de test, publié par les tests de bout en bout." }] }] });

async function createPost(request: APIRequestContext, user: TestUser, title = "Récit de test à Lisbonne") {
  const response = await request.post("/api/v1/posts", {
    headers: auth(user),
    multipart: {
      title,
      photo: { name: "photo.jpg", mimeType: "image/jpeg", buffer: PHOTO },
      photoAlt: "Une photo de test",
      shortDescription: "Résumé du récit de test.",
      body: BODY,
      destinationPlaceId: String(PLACES.lisbon),
      startDate: day(-20),
      endDate: day(-15),
      archetype: "city_break",
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as { id: number; slug: string };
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
