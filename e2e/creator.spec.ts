import { expect, test } from "@playwright/test";
import { auth, createPost, createUser } from "./support";

test.describe("Profil créateur", () => {
  test("statut demandé dès 5 récits, validé par un admin : biographie, liens, destinations, vues anonymes", async ({ request }) => {
    const author = await createUser(request);
    const reader = await createUser(request);
    const admin = await createUser(request, { admin: true });
    const ask = () => request.post("/api/v1/users/me/creator-request", { headers: auth(author) });
    const profileOf = async () => (await request.get(`/api/v1/users/${author.username}`)).json();
    const base = { display_name: "Créatrice", username: author.username, location: "", avatar_seed: null, avatar_background_color: null };
    const update = (data: object) => request.patch("/api/v1/users/me", { headers: auth(author), data: { ...base, ...data } });

    const posts: { id: number; slug: string }[] = [];
    for (let index = 1; index <= 4; index += 1) posts.push(await createPost(request, author, `Récit de créatrice ${index}`));
    // 4 récits : pas encore de demande possible.
    expect((await profileOf()).creator).toBeNull();
    expect((await ask()).status()).toBe(403);
    const early = await update({ bio: "Je raconte Lisbonne." });
    expect(early.status()).toBe(403);
    expect((await early.json()).error).toBe("CREATOR_REQUIRED");
    expect((await request.get("/api/v1/users/me/stats", { headers: auth(author) })).status()).toBe(403);

    posts.push(await createPost(request, author, "Récit de créatrice 5"));
    // 5 récits : la demande part, mais rien n'est ouvert avant la validation d'un admin.
    expect((await ask()).status()).toBe(201);
    expect((await ask()).status()).toBe(409);
    expect((await update({ bio: "Je raconte Lisbonne." })).status()).toBe(403);
    expect((await request.get("/api/v1/admin/creators", { headers: auth(reader) })).status()).toBe(403);
    const { requests } = await (await request.get("/api/v1/admin/creators", { headers: auth(admin) })).json();
    const mine = requests.find((item: { user: { id: string } }) => item.user.id === author.id);
    expect(mine.user.stories).toBe(5);
    const decision = await request.patch(`/api/v1/admin/creators/requests/${mine.id}`, { headers: auth(admin), data: { approved: true } });
    expect(decision.status()).toBe(204);
    expect((await ask()).status()).toBe(409);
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

    // Statut gardé sous 5 récits ; retiré par un admin, plus rien n'est montré.
    expect((await request.delete(`/api/v1/posts/${posts[4].id}`, { headers: auth(author) })).ok()).toBe(true);
    expect((await profileOf()).creator).not.toBeNull();
    expect((await request.delete(`/api/v1/admin/creators/${author.id}`, { headers: auth(admin) })).status()).toBe(204);
    expect((await profileOf()).creator).toBeNull();
  });
});
