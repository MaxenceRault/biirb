import "server-only";
import { getDb } from "@/server/infra/db";
import type { TripPreferences } from "@/schemas/trip.schema";

// Membres actuels d'un voyage (propriétaire compris) : un membre retiré n'est plus compté nulle part.
const MEMBERS = `select t.user_id from trip t where t.id = $1
  union select m.user_id from trip_member m where m.trip_id = $1`;

// Préférences des membres actuels ; null : pas encore données. Propriétaire sans ligne : celles choisies à la création
// du voyage (trip.preferences), si elles existent.
export async function findGroupPreferences(tripId: number): Promise<{ user_id: string; preferences: TripPreferences | null }[]> {
  const db = await getDb();
  const { rows } = await db.query<{ user_id: string; preferences: TripPreferences | null }>(
    `select mb.user_id,
       coalesce(p.preferences, case when mb.user_id = t.user_id and t.preferences <> '{}'::jsonb then t.preferences end) as preferences
     from (${MEMBERS}) mb
     join trip t on t.id = $1
     left join trip_member_preference p on p.trip_id = $1 and p.user_id = mb.user_id`,
    [tripId],
  );
  return rows;
}

export async function upsertMemberPreferences(tripId: number, userId: string, preferences: TripPreferences) {
  const db = await getDb();
  await db.query(
    `insert into trip_member_preference (trip_id, user_id, preferences) values ($1, $2, $3)
     on conflict (trip_id, user_id) do update set preferences = excluded.preferences, updated_at = now()`,
    [tripId, userId, JSON.stringify(preferences)],
  );
}

// Voix sur une proposition en attente de CE voyage : false si elle n'existe pas, n'est pas de ce voyage ou a déjà
// reçu une réponse (acceptée ou refusée).
export async function upsertSuggestionVote(tripId: number, suggestionId: number, userId: string, vote: boolean): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query(
    `insert into trip_suggestion_vote (suggestion_id, user_id, vote)
     select s.id, $3, $4 from trip_suggestion s where s.id = $2 and s.trip_id = $1 and s.status = 'pending'
     on conflict (suggestion_id, user_id) do update set vote = excluded.vote, created_at = now()`,
    [tripId, suggestionId, userId, vote],
  );
  return rowCount === 1;
}

export async function deleteSuggestionVote(tripId: number, suggestionId: number, userId: string): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query(
    `delete from trip_suggestion_vote v using trip_suggestion s
     where v.suggestion_id = s.id and s.id = $2 and s.trip_id = $1 and s.status = 'pending' and v.user_id = $3`,
    [tripId, suggestionId, userId],
  );
  return rowCount === 1;
}

export type SuggestionVotes = { suggestion_id: number; in_favor: number; against: number; mine: boolean | null };

// Voix des membres actuels sur ces propositions de CE voyage, et celle de l'utilisateur (null : pas votée).
export async function findSuggestionVotes(tripId: number, suggestionIds: number[], userId: string): Promise<SuggestionVotes[]> {
  if (suggestionIds.length === 0) return [];
  const db = await getDb();
  const { rows } = await db.query<SuggestionVotes>(
    `select s.id as suggestion_id,
       (count(*) filter (where v.vote))::int as in_favor,
       (count(*) filter (where v.vote = false))::int as against,
       bool_or(v.vote) filter (where v.user_id = $3) as mine
     from trip_suggestion s
     join trip_suggestion_vote v on v.suggestion_id = s.id and v.user_id in (${MEMBERS})
     where s.trip_id = $1 and s.id = any($2::int[])
     group by s.id`,
    [tripId, suggestionIds, userId],
  );
  return rows;
}
