import { expect, test } from "@playwright/test";
import { auth, createPost, createUser, type TestUser } from "./support";

const BASE = "/api/v1/users/me/collections";

test.describe("Collections de récits enregistrés", () => {
  test("ranger enregistre, retirer l'enregistrement vide les collections, collections privées", async ({ request }) => {
    const author = await createUser(request);
    const reader = await createUser(request);
    const other = await createUser(request);
    const post = await createPost(request, author);
    const collections = async (user: TestUser) => (await (await request.get(`${BASE}?postId=${post.id}`, { headers: auth(user) })).json()).collections;
    const saved = async () => (await (await request.get(`/api/v1/posts/${post.id}/reactions`, { headers: auth(reader) })).json()).saved;

    expect(await collections(reader)).toEqual([]);
    const created = await request.post(BASE, { headers: auth(reader), data: { name: "Japon" } });
    expect(created.status()).toBe(201);
    const [japan] = (await created.json()).collections;
    expect(japan).toMatchObject({ name: "Japon", count: 0, contains: false });
    expect((await request.post(BASE, { headers: auth(reader), data: { name: "Japon" } })).status()).toBe(409);
    expect((await request.post(BASE, { headers: auth(reader), data: { name: "Japon", color: "red" } })).status()).toBe(400);

    // Ranger un récit l'enregistre aussi.
    expect(await saved()).toBe(false);
    expect((await request.put(`${BASE}/${japan.id}/posts/${post.id}`, { headers: auth(reader) })).ok()).toBe(true);
    expect(await saved()).toBe(true);
    const ideas = (await (await request.post(`${BASE}?postId=${post.id}`, { headers: auth(reader), data: { name: "Idées" } })).json()).collections[1];
    await request.put(`${BASE}/${ideas.id}/posts/${post.id}`, { headers: auth(reader) });
    expect((await collections(reader)).map((item: { contains: boolean }) => item.contains)).toEqual([true, true]);
    const me = await (await request.get("/api/v1/users/me", { headers: auth(reader) })).json();
    expect(me.collections).toEqual([
      { id: japan.id, name: "Japon", post_ids: [post.id] },
      { id: ideas.id, name: "Idées", post_ids: [post.id] },
    ]);

    // Collection d'un autre : introuvable ; jamais sur le profil public.
    expect((await request.put(`${BASE}/${japan.id}/posts/${post.id}`, { headers: auth(other) })).status()).toBe(404);
    expect(JSON.stringify(await (await request.get(`/api/v1/users/${reader.username}`)).json())).not.toContain("Japon");

    // Retirer d'une collection : toujours enregistré. Retirer l'enregistrement : retiré de toutes.
    expect((await request.delete(`${BASE}/${japan.id}/posts/${post.id}`, { headers: auth(reader) })).ok()).toBe(true);
    expect(await saved()).toBe(true);
    expect((await request.delete(`/api/v1/posts/${post.id}/save`, { headers: auth(reader) })).ok()).toBe(true);
    expect((await collections(reader)).map((item: { contains: boolean }) => item.contains)).toEqual([false, false]);

    // Supprimer une collection garde les récits enregistrés.
    await request.put(`${BASE}/${ideas.id}/posts/${post.id}`, { headers: auth(reader) });
    expect((await request.delete(`${BASE}/${ideas.id}`, { headers: auth(reader) })).ok()).toBe(true);
    expect(await saved()).toBe(true);
    expect((await collections(reader)).map((item: { name: string }) => item.name)).toEqual(["Japon"]);
  });

  test("20 collections au plus", async ({ request }) => {
    const user = await createUser(request);
    for (let index = 1; index <= 20; index += 1) {
      expect((await request.post(BASE, { headers: auth(user), data: { name: `Collection ${index}` } })).status()).toBe(201);
    }
    const refused = await request.post(BASE, { headers: auth(user), data: { name: "Une de trop" } });
    expect(refused.status()).toBe(409);
    expect((await refused.json()).error).toBe("COLLECTION_LIMIT");
  });
});
