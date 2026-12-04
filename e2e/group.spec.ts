import { expect, test, type APIRequestContext } from "@playwright/test";
import { auth, createTrip, createUser, getTrip, type TestUser } from "./support";

// Invitation par pseudo acceptée : le membre rejoint le voyage avec ce rôle.
async function addMember(request: APIRequestContext, owner: TestUser, tripId: string, member: TestUser, role: "editor" | "viewer") {
  expect((await request.post(`/api/v1/trips/${tripId}/members`, { headers: auth(owner), data: { username: member.username, role } })).ok()).toBe(true);
  const { invitations } = await (await request.get("/api/v1/trips/invitations", { headers: auth(member) })).json();
  expect((await request.patch(`/api/v1/trips/invitations/${invitations[0].id}`, { headers: auth(member), data: { accepted: true } })).ok()).toBe(true);
}

test.describe("Voyage de groupe", () => {
  test("préférences de chaque membre (lecteur compris), synthèse anonyme", async ({ request }) => {
    const owner = await createUser(request);
    const friend = await createUser(request);
    const stranger = await createUser(request);
    const tripId = await createTrip(request, owner);
    expect((await getTrip(request, owner, tripId)).group).toBeNull();

    await addMember(request, owner, tripId, friend, "viewer");
    expect((await getTrip(request, owner, tripId)).group).toEqual({ members: 2, mine: null, suggested: null, synthesis: { answered: 0, entries: [] } });
    // Style choisi à l'accueil (/welcome) : préremplit ses préférences, sans compter tant qu'il n'a pas enregistré.
    const profile = { interests: [], placeIds: [], style: { pace: 1 } };
    expect((await request.put("/api/v1/users/me/travel-profile", { headers: auth(friend), data: profile })).ok()).toBe(true);
    expect((await getTrip(request, friend, tripId)).group).toMatchObject({ mine: null, suggested: { pace: 1 }, synthesis: { answered: 0 } });

    const put = (user: TestUser, data: unknown) => request.put(`/api/v1/trips/${tripId}/preferences`, { headers: auth(user), data });
    expect((await put(owner, { pace: -2, effort: 1 })).ok()).toBe(true);
    expect((await put(friend, { pace: 2, effort: 1 })).ok()).toBe(true);
    expect((await put(friend, { pace: 2, mood: 1 })).status()).toBe(400);
    expect((await put(stranger, { pace: 1 })).status()).toBe(404);

    const { group } = await getTrip(request, friend, tripId);
    expect(group.mine).toEqual({ pace: 2, effort: 1 });
    expect(group.suggested).toBeNull();
    expect(group.synthesis).toEqual({
      answered: 2,
      entries: [
        { key: "pace", kind: "split", low: { level: -2, count: 1 }, high: { level: 2, count: 1 } },
        { key: "effort", kind: "lean", level: 1, count: 2 },
      ],
    });
    // Anonyme : jamais qui a choisi quoi.
    expect(JSON.stringify(group)).not.toContain(owner.username);
  });

  test("vote consultatif sur une proposition : lecteur compris, rien ne s'applique tout seul", async ({ request }) => {
    const owner = await createUser(request);
    const friend = await createUser(request);
    const tripId = await createTrip(request, owner);
    await addMember(request, owner, tripId, friend, "viewer");

    // Faux Gemini : « ajoute » donne une proposition d'ajout (« Croisière de test »).
    const sent = await request.post(`/api/v1/trips/${tripId}/messages`, { headers: auth(owner), data: { content: "Ajoute une croisière" } });
    expect(sent.ok()).toBe(true);
    const suggestion = (await sent.json()).messages.flatMap((message: { suggestions: { id: number }[] }) => message.suggestions)[0];
    expect(suggestion.votes).toEqual({ in_favor: 0, against: 0, mine: null });
    const vote = (user: TestUser, value: boolean | null) =>
      value === null
        ? request.delete(`/api/v1/trips/${tripId}/suggestions/${suggestion.id}/vote`, { headers: auth(user) })
        : request.put(`/api/v1/trips/${tripId}/suggestions/${suggestion.id}/vote`, { headers: auth(user), data: { vote: value } });
    const votesOf = async (response: Awaited<ReturnType<typeof vote>>) => {
      expect(response.ok()).toBe(true);
      const { messages } = await response.json();
      return messages.flatMap((message: { suggestions: { id: number; votes: unknown }[] }) => message.suggestions).find((item: { id: number }) => item.id === suggestion.id).votes;
    };

    expect(await votesOf(await vote(friend, true))).toEqual({ in_favor: 1, against: 0, mine: true });
    expect(await votesOf(await vote(owner, false))).toEqual({ in_favor: 1, against: 1, mine: false });
    expect(await votesOf(await vote(friend, null))).toEqual({ in_favor: 0, against: 1, mine: null });
    // Consultatif : la majorité ne l'applique pas, la proposition attend toujours un éditeur.
    expect((await getTrip(request, owner, tripId)).items.some((item: { title: string }) => item.title === "Croisière de test")).toBe(false);

    expect((await request.patch(`/api/v1/trips/${tripId}/suggestions/${suggestion.id}`, { headers: auth(owner), data: { accepted: true } })).ok()).toBe(true);
    expect((await vote(friend, true)).status()).toBe(404);
  });
});
