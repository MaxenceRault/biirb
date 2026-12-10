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
    expect((await getTrip(request, owner, tripId)).group).toEqual({ members: 2, mine: null, suggested: null, synthesis: { answered: 0, entries: [] }, votes: [] });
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

  test("vote décisionnel sur une proposition de Biirbou : égalité tranchée par le propriétaire, refus définitif", async ({ request }) => {
    const owner = await createUser(request);
    const friend = await createUser(request);
    const tripId = await createTrip(request, owner);
    await addMember(request, owner, tripId, friend, "viewer");

    // Faux Gemini : « ajoute » donne une proposition d'ajout (« Croisière de test »), mise au vote dès sa création.
    const sent = await request.post(`/api/v1/trips/${tripId}/messages`, { headers: auth(owner), data: { content: "Ajoute une croisière" } });
    expect(sent.ok()).toBe(true);
    const suggestion = (await sent.json()).messages.flatMap((message: { suggestions: { id: number }[] }) => message.suggestions)[0];
    expect(suggestion.votes).toEqual({ in_favor: 0, against: 0, mine: null });
    expect(Date.parse(suggestion.vote_deadline) - Date.now()).toBeLessThanOrEqual(48 * 3600 * 1000);
    const vote = (user: TestUser, value: boolean | null) =>
      value === null
        ? request.delete(`/api/v1/trips/${tripId}/suggestions/${suggestion.id}/vote`, { headers: auth(user) })
        : request.put(`/api/v1/trips/${tripId}/suggestions/${suggestion.id}/vote`, { headers: auth(user), data: { vote: value } });
    const current = async (response: Awaited<ReturnType<typeof vote>>) => {
      expect(response.ok()).toBe(true);
      const { messages } = await response.json();
      return messages.flatMap((message: { suggestions: { id: number }[] }) => message.suggestions).find((item: { id: number }) => item.id === suggestion.id);
    };
    const hasCruise = async () => (await getTrip(request, owner, tripId)).items.some((item: { title: string }) => item.title === "Croisière de test");

    // Voyage à deux : le propriétaire vote pour seul, rien ne s'applique tant que l'autre n'a pas voté.
    expect(await current(await vote(owner, true))).toMatchObject({ status: "pending", votes: { in_favor: 1, against: 0, mine: true } });
    expect(await hasCruise()).toBe(false);
    expect(await current(await vote(owner, null))).toMatchObject({ status: "pending", votes: { in_favor: 0 } });

    // Un lecteur pour, le propriétaire n'a pas voté : tant que tout le monde n'a pas voté, rien n'est décidé.
    expect(await current(await vote(friend, true))).toMatchObject({ status: "pending", votes: { in_favor: 1, against: 0, mine: true } });
    expect(await current(await vote(friend, null))).toMatchObject({ status: "pending", votes: { in_favor: 0, against: 0, mine: null } });
    expect(await current(await vote(friend, true))).toMatchObject({ status: "pending" });
    // Refuser (éditeur), c'est voter contre : tout le monde a voté, 1 contre 1, le camp du propriétaire gagne ; un « oui » ensuite ne change rien.
    expect((await request.patch(`/api/v1/trips/${tripId}/suggestions/${suggestion.id}`, { headers: auth(owner), data: { accepted: false } })).ok()).toBe(true);
    expect(await hasCruise()).toBe(false);
    expect((await request.patch(`/api/v1/trips/${tripId}/suggestions/${suggestion.id}`, { headers: auth(owner), data: { accepted: true } })).status()).toBe(404);
    expect((await vote(friend, true)).status()).toBe(404);
    expect((await getTrip(request, owner, tripId)).group.votes[0]).toMatchObject({ id: suggestion.id, status: "rejected", proposer: null });

    // Refusée par le groupe : ni remise par Biirbou, ni ajoutée à la main pendant 7 jours.
    const again = await request.post(`/api/v1/trips/${tripId}/messages`, { headers: auth(owner), data: { content: "Ajoute une croisière" } });
    expect(again.ok()).toBe(true);
    const { messages } = await again.json();
    expect(messages.at(-1).suggestions).toEqual([]);
    const { trip } = await getTrip(request, owner, tripId);
    const manual = { day: trip.start_date, startTime: "10:00", title: "Croisière de test", description: "", category: "activity" };
    const added = await request.post(`/api/v1/trips/${tripId}/items`, { headers: auth(owner), data: manual });
    expect(added.status()).toBe(409);
    expect((await added.json()).error).toBe("VOTE_REFUSED");
    expect(await hasCruise()).toBe(false);
  });

  test("changement à la main dans un voyage de groupe : mis au vote, appliqué seulement par la majorité", async ({ request }) => {
    const owner = await createUser(request);
    const editor = await createUser(request);
    const reader = await createUser(request);
    const tripId = await createTrip(request, owner);
    await addMember(request, owner, tripId, editor, "editor");
    await addMember(request, owner, tripId, reader, "viewer");
    const { trip } = await getTrip(request, owner, tripId);
    const picnic = () => getTrip(request, owner, tripId).then((detail) => detail.items.find((item: { title: string }) => item.title === "Pique-nique du groupe"));
    const pending = async () => (await getTrip(request, owner, tripId)).group.votes.find((vote: { status: string }) => vote.status === "pending");
    const vote = (user: TestUser, id: number, value: boolean) =>
      request.put(`/api/v1/trips/${tripId}/suggestions/${id}/vote`, { headers: auth(user), data: { vote: value } });

    // Ajout d'un éditeur : 202, rien n'est ajouté, sa voix « pour » est comptée.
    const added = await request.post(`/api/v1/trips/${tripId}/items`, {
      headers: auth(editor),
      data: { day: trip.start_date, startTime: "12:00", title: "Pique-nique du groupe", description: "", category: "food" },
    });
    expect(added.status()).toBe(202);
    expect((await added.json()).proposed).toBe(true);
    expect(await picnic()).toBeUndefined();
    const addVote = await pending();
    expect(addVote).toMatchObject({ action: "add", in_favor: 1, against: 0, mine: null });

    // Le propriétaire vote pour : 2 pour sur 3, mais le lecteur n'a pas voté, rien ne s'applique (pas de décision seul).
    expect((await vote(owner, addVote.id, true)).ok()).toBe(true);
    expect(await picnic()).toBeUndefined();
    // Tout le monde a voté : 2 contre 1, ajoutée (saisie à la main).
    expect((await vote(reader, addVote.id, false)).ok()).toBe(true);
    const item = await picnic();
    expect(item).toMatchObject({ origin: "manual" });

    // Décision du groupe : pas d'« Annuler » d'un éditeur.
    expect((await getTrip(request, editor, tripId)).undo).toBeNull();
    const undone = await request.post(`/api/v1/trips/${tripId}/undo`, { headers: auth(editor) });
    expect(undone.status()).toBe(409);
    expect((await undone.json()).error).toBe("VOTED_CHANGE");

    // Suppression : mise au vote, l'activité reste, et personne ne la modifie ni ne la verrouille d'ici la décision.
    expect((await request.delete(`/api/v1/trips/${tripId}/items/${item.id}`, { headers: auth(editor) })).status()).toBe(202);
    expect(await picnic()).toBeDefined();
    const locked = await request.patch(`/api/v1/trips/${tripId}/items/${item.id}`, { headers: auth(owner), data: { pinned: true } });
    expect(locked.status()).toBe(409);
    expect((await locked.json()).error).toBe("VOTE_PENDING");
    const deleteVote = await pending();
    expect(deleteVote).toMatchObject({ action: "delete", in_favor: 1 });
    expect((await vote(owner, deleteVote.id, false)).ok()).toBe(true);
    expect((await vote(reader, deleteVote.id, false)).ok()).toBe(true);
    expect(await picnic()).toBeDefined();
    expect((await getTrip(request, owner, tripId)).group.votes.find((entry: { id: number }) => entry.id === deleteVote.id)).toMatchObject({ status: "rejected" });
  });
});
