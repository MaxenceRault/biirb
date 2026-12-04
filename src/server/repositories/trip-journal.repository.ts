import "server-only";
import { getDb } from "@/server/infra/db";
import type { StoryLayout, TripFeedback, TripItemCategory, TripPreferences } from "@/schemas/trip.schema";

export const TRIP_JOURNAL_REOPEN_DAYS = 3;

export type TripJournalChanges = {
  // Activités du programme commun que ce membre n'a pas faites.
  skipped: number[];
  // Ce qu'il a fait en dehors du programme.
  added: { day: string; time: string; title: string; category: TripItemCategory }[];
};

export type TripJournalRow = TripJournalChanges & { finalized_at: string | null; reopen_until: string | null };

// Carnet d'un membre : ses écarts au programme (jamais une copie du planning). null : programme suivi tel quel.
export async function findTripJournal(tripId: number, userId: string): Promise<TripJournalRow | null> {
  const db = await getDb();
  const { rows } = await db.query<TripJournalRow>(
    `select changes -> 'skipped' as skipped, changes -> 'added' as added, finalized_at,
       finalized_at + make_interval(days => $3) as reopen_until
     from trip_journal where trip_id = $1 and user_id = $2`,
    [tripId, userId, TRIP_JOURNAL_REOPEN_DAYS],
  );
  return rows[0] ?? null;
}

// false : carnet déjà finalisé (rien n'est écrit, vérifié dans la même requête).
export async function saveTripJournal(tripId: number, userId: string, changes: TripJournalChanges, finalize: boolean): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query(
    `insert into trip_journal (trip_id, user_id, changes, finalized_at) values ($1, $2, $3, case when $4 then now() end)
     on conflict (trip_id, user_id) do update
       set changes = excluded.changes, finalized_at = excluded.finalized_at, updated_at = now()
       where trip_journal.finalized_at is null`,
    [tripId, userId, JSON.stringify(changes), finalize],
  );
  return rowCount === 1;
}

// false : pas de carnet finalisé, ou finalisé depuis plus de TRIP_JOURNAL_REOPEN_DAYS jours.
export async function reopenTripJournal(tripId: number, userId: string): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query(
    `update trip_journal set finalized_at = null, updated_at = now()
     where trip_id = $1 and user_id = $2 and finalized_at > now() - make_interval(days => $3)`,
    [tripId, userId, TRIP_JOURNAL_REOPEN_DAYS],
  );
  return rowCount === 1;
}

// Retour pour Biirbou d'un membre sur ce voyage (null : pas encore répondu).
export async function findTripFeedback(tripId: number, userId: string): Promise<TripFeedback | null> {
  const db = await getDb();
  const { rows } = await db.query<{ answers: TripFeedback }>("select answers from trip_feedback where trip_id = $1 and user_id = $2", [tripId, userId]);
  return rows[0]?.answers ?? null;
}

export async function saveTripFeedback(tripId: number, userId: string, answers: TripFeedback) {
  const db = await getDb();
  await db.query(
    `insert into trip_feedback (trip_id, user_id, answers) values ($1, $2, $3)
     on conflict (trip_id, user_id) do update set answers = excluded.answers, updated_at = now()`,
    [tripId, userId, JSON.stringify(answers)],
  );
}

// Dernier retour du voyageur, avec les curseurs choisis pour ce voyage-là et son titre (préremplissage).
export async function findLatestTripFeedback(
  userId: string,
): Promise<{ answers: TripFeedback; preferences: TripPreferences | null; title: string } | null> {
  const db = await getDb();
  const { rows } = await db.query<{ answers: TripFeedback; preferences: TripPreferences | null; title: string }>(
    `select f.answers, t.preferences, t.title from trip_feedback f join trip t on t.id = f.trip_id
     where f.user_id = $1 order by f.updated_at desc limit 1`,
    [userId],
  );
  return rows[0] ?? null;
}

export type TripStoryRow = { highlights: { itemId: number; rating: number; opinion: string }[]; message: string | null; layout: StoryLayout };

// « Raconter mon voyage » d'un membre (null : pas encore commencé).
export async function findTripStory(tripId: number, userId: string): Promise<TripStoryRow | null> {
  const db = await getDb();
  const { rows } = await db.query<TripStoryRow>("select highlights, message, layout from trip_story where trip_id = $1 and user_id = $2", [tripId, userId]);
  return rows[0] ?? null;
}

export async function saveTripStory(tripId: number, userId: string, story: TripStoryRow) {
  const db = await getDb();
  await db.query(
    `insert into trip_story (trip_id, user_id, highlights, message, layout) values ($1, $2, $3, $4, $5)
     on conflict (trip_id, user_id) do update
       set highlights = excluded.highlights, message = excluded.message, layout = excluded.layout, updated_at = now()`,
    [tripId, userId, JSON.stringify(story.highlights), story.message, story.layout],
  );
}
