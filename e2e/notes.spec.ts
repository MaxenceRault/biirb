import { expect, test } from "@playwright/test";
import { auth, createTrip, createUser, getTrip, grantTripPass, shiftTrip } from "./support";

test.describe("Notes des voyageurs", () => {
  test("bloc-notes du voyage : écrit par un éditeur, sans changer la version du titre et du budget", async ({ request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    const before = (await getTrip(request, user, tripId)).trip.version;

    const saved = await request.patch(`/api/v1/trips/${tripId}`, { headers: auth(user), data: { notes: "  Code résa : AB12 https://example.com  " } });
    expect(saved.ok()).toBe(true);
    const { trip } = await saved.json();
    expect(trip.notes).toBe("Code résa : AB12 https://example.com");
    expect(trip.version).toBe(before);

    expect((await request.patch(`/api/v1/trips/${tripId}`, { headers: auth(user), data: { notes: "x".repeat(5001) } })).status()).toBe(400);
    const cleared = await request.patch(`/api/v1/trips/${tripId}`, { headers: auth(user), data: { notes: "" } });
    expect((await cleared.json()).trip.notes).toBeNull();
  });

  test("note d'une activité : permise sur une activité verrouillée et après le voyage, refusée au lecteur", async ({ request }) => {
    const [owner, friend] = [await createUser(request), await createUser(request)];
    const tripId = await createTrip(request, owner);
    const { items } = await getTrip(request, owner, tripId);
    const path = `/api/v1/trips/${tripId}/items/${items[0].id}`;

    expect((await request.patch(path, { headers: auth(owner), data: { pinned: true } })).ok()).toBe(true);
    const saved = await request.put(`${path}/note`, { headers: auth(owner), data: { note: "RDV 8h45 entrée sud" } });
    expect(saved.ok()).toBe(true);
    const item = (await saved.json()).items.find((entry: { id: number }) => entry.id === items[0].id);
    expect(item.note).toBe("RDV 8h45 entrée sud");
    // Ni contenu modifié à la main, ni nouvelle version (seul le verrouillage l'a incrémentée) : ce n'est pas le programme.
    expect(item.origin).toBe(items[0].origin);
    expect(item.version).toBe(items[0].version + 1);

    expect((await request.put(`${path}/note`, { headers: auth(owner), data: { note: "x", extra: 1 } })).status()).toBe(400);
    expect((await request.put(`${path}/note`, { headers: auth(owner), data: { note: "x".repeat(1001) } })).status()).toBe(400);
    expect((await request.put(`/api/v1/trips/${tripId}/items/2147483647/note`, { headers: auth(owner), data: { note: "x" } })).status()).toBe(404);

    await request.post(`/api/v1/trips/${tripId}/members`, { headers: auth(owner), data: { username: friend.username, role: "viewer" } });
    const { invitations } = await (await request.get("/api/v1/trips/invitations", { headers: auth(friend) })).json();
    await request.patch(`/api/v1/trips/invitations/${invitations[0].id}`, { headers: auth(friend), data: { accepted: true } });
    expect((await getTrip(request, friend, tripId)).items[0].note).toBe("RDV 8h45 entrée sud");
    expect((await request.put(`${path}/note`, { headers: auth(friend), data: { note: "Pas permis" } })).status()).toBe(403);

    // Voyage terminé (programme figé) : la note reste modifiable.
    await shiftTrip(tripId, -40);
    expect((await request.put(`${path}/note`, { headers: auth(owner), data: { note: "" } })).ok()).toBe(true);
  });

  test("export PDF : carnet de voyage et planning classique avec les notes", async ({ request }) => {
    const user = await createUser(request);
    const tripId = await createTrip(request, user);
    await grantTripPass(tripId);
    const { items } = await getTrip(request, user, tripId);
    await request.put(`/api/v1/trips/${tripId}/items/${items[0].id}/note`, { headers: auth(user), data: { note: "Billets : https://example.com/b" } });
    await request.patch(`/api/v1/trips/${tripId}`, { headers: auth(user), data: { notes: "Assurance : contrat 123" } });

    for (const template of ["booklet", "classic"]) {
      const pdf = await request.get(`/api/v1/trips/${tripId}/export/pdf?template=${template}`, { headers: auth(user) });
      expect(pdf.status()).toBe(200);
      expect(pdf.headers()["content-type"]).toContain("application/pdf");
      expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
    }
  });
});
