import { expect, test } from "@playwright/test";
import { auth, createPost, createUser } from "./support";

test.describe("Profil créateur", () => {
  test("statut dès 5 récits : biographie, liens, destinations ; vues anonymes réservées au créateur", async ({ request }) => {
    const author = await createUser(request);
    const reader = await createUser(request);
    const profileOf = async () => (await request.get(`/api/v1/users/${author.username}`)).json();
    const base = { display_name: "Créatrice", username: author.username, location: "", avatar_seed: null, avatar_background_color: null };
    const update = (data: object) => request.patch("/api/v1/users/me", { headers: auth(author), data: { ...base, ...data } });

    const posts: { id: number; slug: string }[] = [];
    for (let index = 1; index <= 4; index += 1) posts.push(await createPost(request, author, `Récit de créatrice ${index}`));
    // 4 récits : pas encore créateur.
    expect((await profileOf()).creator).toBeNull();
    const early = await update({ bio: "Je raconte Lisbonne." });
    expect(early.status()).toBe(403);
    expect((await early.json()).error).toBe("CREATOR_REQUIRED");
    expect((await request.get("/api/v1/users/me/stats", { headers: auth(author) })).status()).toBe(403);

    posts.push(await createPost(request, author, "Récit de créatrice 5"));
    // Liens : réseaux connus et un seul site personnel, en https.
    expect((await update({ links: ["https://site-un.fr", "https://site-deux.fr"] })).status()).toBe(400);
    expect((await update({ links: ["http://instagram.com/creatrice"] })).status()).toBe(400);
    const links = ["https://www.instagram.com/creatrice", "https://mon-carnet.fr"];
    expect((await update({ bio: "Je raconte Lisbonne.", links })).ok()).toBe(true);
    expect((await profileOf()).creator).toEqual({ bio: "Je raconte Lisbonne.", links, favoriteCountries: ["PT"] });

    // Vues : la lecture de l'auteur ne compte pas ; un visiteur sans compte, une fois par appareil et par jour.
    expect((await request.post(`/api/v1/posts/${posts[0].id}/view`, { headers: auth(author) })).status()).toBe(204);
    expect((await request.post(`/api/v1/posts/${posts[1].id}/view`)).status()).toBe(204);
    expect((await request.post(`/api/v1/posts/${posts[1].id}/view`)).status()).toBe(204);
    expect((await request.post("/api/v1/posts/999999999/view")).status()).toBe(204);

    const stats = await (await request.get("/api/v1/users/me/stats", { headers: auth(author) })).json();
    expect(stats.views30d).toBe(1);
    expect(stats.stories.find((story: { id: number }) => story.id === posts[1].id)).toMatchObject({ views_30d: 1, views_total: 1 });
    expect(stats.stories.find((story: { id: number }) => story.id === posts[0].id)).toMatchObject({ views_30d: 0 });
    // Statistiques : jamais pour quelqu'un d'autre.
    expect((await request.get("/api/v1/users/me/stats", { headers: auth(reader) })).status()).toBe(403);
  });
});
