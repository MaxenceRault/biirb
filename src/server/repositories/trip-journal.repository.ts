import "server-only";
import { getDb } from "@/server/infra/db";
import type { TripItemCategory } from "@/schemas/trip.schema";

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
