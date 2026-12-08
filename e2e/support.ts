import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { SignJWT } from "jose";
import pg from "pg";

// Outils partagés des tests de bout en bout : comptes, voyages, accès direct à la base de test.

export const BASE_URL = "http://localhost:3100";
export const ORIGIN = { Origin: BASE_URL };
export const PASSWORD = "MotDePasse-e2e-123";
// Lieux GeoNames (src/server/places/places.json).
export const PLACES = { lisbon: 2267057, porto: 2735943, kyoto: 1857910 };
export const PHOTO = fs.readFileSync("e2e/fixtures/photo.jpg");

let pool: pg.Pool | null = null;

// Requête directe sur la base de test, en superutilisateur : préparer un cas (rôle admin, voyage passé, pass…).
export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (!pool) {
    const url = new URL(process.env.E2E_ADMIN_DATABASE_URL!);
    url.pathname = "/brb_e2e";
    pool = new pg.Pool({ connectionString: url.toString(), max: 2 });
  }
  const { rows } = await pool.query(text, params);
  return rows as T[];
}

export type TestUser = { id: string; username: string; email: string; token: string };

export function auth(user: TestUser) {
  return { Authorization: `Bearer ${user.token}` };
}

// Compte neuf (email unique) ; admin : rôle donné en base, comme le ferait un autre admin.
export async function createUser(request: APIRequestContext, { admin = false } = {}): Promise<TestUser> {
  const email = `e2e-${randomUUID()}@example.com`;
  const response = await request.post("/api/v1/auth/register", {
    headers: ORIGIN,
    data: { name: "Voyageur Test", email, password: PASSWORD, acceptTerms: true },
  });
  expect(response.status()).toBe(201);
  const { token, user } = await response.json();
  if (admin) await sql("update users set role = 'admin' where id = $1", [user.id]);
  return { id: user.id, username: user.username, email, token };
}

// Jour AAAA-MM-JJ à `offset` jours d'aujourd'hui (UTC).
export function day(offset: number) {
  return new Date(Date.now() + offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// Voyage généré par le faux Gemini du mode test : 3 activités par jour (09:00, 12:30, 19:30) et une anecdote par jour.
export async function createTrip(request: APIRequestContext, user: TestUser, { start = day(30), end = day(32) } = {}) {
  const response = await request.post("/api/v1/trips", {
    headers: auth(user),
    data: { destinations: [{ placeId: PLACES.lisbon }], startDate: start, endDate: end, archetype: "city_break", travelers: 2 },
  });
  expect(response.status()).toBe(201);
  const { id } = await response.json();
  return id as string;
}

export const BODY = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Un récit de test, publié par les tests de bout en bout." }] }] });

// Récit publié à Lisbonne (city_break, 6 jours il y a trois semaines) : photo vérifiée par le faux Gemini.
export async function createPost(request: APIRequestContext, user: TestUser, title = "Récit de test à Lisbonne") {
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

export async function getTrip(request: APIRequestContext, user: TestUser, tripId: string) {
  const response = await request.get(`/api/v1/trips/${tripId}`, { headers: auth(user) });
  expect(response.status()).toBe(200);
  return response.json();
}

// Décale tout le voyage (dates, activités, logements) de `days` jours : le mettre dans le passé ou en cours.
export async function shiftTrip(tripId: string, days: number) {
  const where = "trip_id = (select id from trip where public_id = $1)";
  await sql(`update trip set start_date = start_date + $2::int, end_date = end_date + $2::int where public_id = $1`, [tripId, days]);
  for (const table of ["trip_item", "trip_lodging", "trip_day", "trip_day_anecdote"]) {
    await sql(`update ${table} set day = day + $2::int where ${where}`, [tripId, days]);
  }
}

export async function grantTripPass(tripId: string) {
  // Pass offert (granted_by obligatoire sans paiement) : par le propriétaire du voyage, pour le test.
  await sql("insert into trip_pass (trip_id, granted_by, assigned_at) select id, user_id, now() from trip where public_id = $1", [tripId]);
}

// Token signé avec le secret de cette session de tests (faux token, token expiré…).
export async function signToken(userId: string, expiresIn: string | number) {
  return new SignJWT().setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(process.env.E2E_JWT_SECRET));
}

// stay : formulaire déjà ouvert et préparé par le test (« Se souvenir de moi » coché).
export async function login(page: Page, user: TestUser, { stay = false } = {}) {
  if (!stay) await page.goto("/login");
  await page.locator("#login-email").fill(user.email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

// Aucune barre de défilement horizontale (passe mobile).
export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}
