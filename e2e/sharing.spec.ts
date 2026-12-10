import { expect, test } from "@playwright/test";
import { auth, createTrip, createUser, day } from "./support";

test.describe("Voyages partagés", () => {
  test("invitation par pseudo acceptée : le lecteur consulte mais ne modifie pas", async ({ request }) => {
    const [owner, friend] = [await createUser(request), await createUser(request)];
    const tripId = await createTrip(request, owner);
    const invite = await request.post(`/api/v1/trips/${tripId}/members`, { headers: auth(owner), data: { username: friend.username, role: "viewer" } });
    expect(invite.ok()).toBe(true);

    // L'invité est prévenu dans le centre de notifications, avant même d'être membre ; une seule pour une invitation renvoyée.
    expect((await request.post(`/api/v1/trips/${tripId}/members`, { headers: auth(owner), data: { username: friend.username, role: "viewer" } })).ok()).toBe(true);
    const inbox = await (await request.get("/api/v1/users/me/notifications", { headers: auth(friend) })).json();
    expect(inbox.unread).toBe(1);
    expect(inbox.notifications[0]).toMatchObject({ kind: "trip_invitation", trip: { id: tripId }, read: false });
    // Effacée une par une, seulement par son destinataire.
    const notificationPath = `/api/v1/users/me/notifications/${inbox.notifications[0].id}`;
    expect((await request.delete(notificationPath, { headers: auth(owner) })).status()).toBe(404);
    expect((await request.delete(notificationPath, { headers: auth(friend) })).status()).toBe(204);
    expect((await (await request.get("/api/v1/users/me/notifications", { headers: auth(friend) })).json()).notifications).toHaveLength(0);

    const { invitations } = await (await request.get("/api/v1/trips/invitations", { headers: auth(friend) })).json();
    expect(invitations).toHaveLength(1);
    expect((await request.patch(`/api/v1/trips/invitations/${invitations[0].id}`, { headers: auth(friend), data: { accepted: true } })).ok()).toBe(true);

    expect((await request.get(`/api/v1/trips/${tripId}`, { headers: auth(friend) })).status()).toBe(200);
    const add = await request.post(`/api/v1/trips/${tripId}/items`, {
      headers: auth(friend),
      data: { day: day(31), startTime: "10:00", durationMinutes: 60, title: "Pas permis", description: "", category: "activity" },
    });
    expect(add.status()).toBe(403);
    expect((await request.delete(`/api/v1/trips/${tripId}`, { headers: auth(friend) })).status()).toBe(403);
  });

  test("un éditeur propose un changement au vote, seul le propriétaire gère les membres", async ({ request }) => {
    const [owner, editor, third] = [await createUser(request), await createUser(request), await createUser(request)];
    const tripId = await createTrip(request, owner);
    await request.post(`/api/v1/trips/${tripId}/members`, { headers: auth(owner), data: { username: editor.username, role: "editor" } });
    const { invitations } = await (await request.get("/api/v1/trips/invitations", { headers: auth(editor) })).json();
    await request.patch(`/api/v1/trips/invitations/${invitations[0].id}`, { headers: auth(editor), data: { accepted: true } });

    const add = await request.post(`/api/v1/trips/${tripId}/items`, {
      headers: auth(editor),
      data: { day: day(31), startTime: "10:00", durationMinutes: 60, title: "Ajout de l'éditeur", description: "", category: "activity" },
    });
    // Voyage de groupe : l'ajout part au vote (202) ; le propriétaire n'a pas voté, rien n'est ajouté.
    expect(add.status()).toBe(202);
    expect((await add.json()).items.some((item: { title: string }) => item.title === "Ajout de l'éditeur")).toBe(false);
    const invite = await request.post(`/api/v1/trips/${tripId}/members`, { headers: auth(editor), data: { username: third.username, role: "viewer" } });
    expect(invite.status()).toBe(403);
  });
});
