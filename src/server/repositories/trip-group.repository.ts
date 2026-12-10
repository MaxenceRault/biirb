import "server-only";
import { getDb } from "@/server/infra/db";
import type { TripItemCategory, TripPreferences, TripSuggestionAction } from "@/schemas/trip.schema";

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

// Voix sur une proposition en attente de CE voyage : false si elle n'existe pas, n'est pas de ce voyage, est déjà
// décidée ou si son vote est fini. Première voix sur une proposition pas encore mise au vote (faite avant que le voyage soit à plusieurs) :
// le vote s'ouvre avec cette fin.
export async function upsertSuggestionVote(tripId: number, suggestionId: number, userId: string, vote: boolean, deadline: Date): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query(
    `with s as (
       update trip_suggestion set vote_deadline = coalesce(vote_deadline, $5)
       where id = $2 and trip_id = $1 and status = 'pending' and (vote_deadline is null or vote_deadline > now())
       returning id
     )
     insert into trip_suggestion_vote (suggestion_id, user_id, vote)
     select id, $3, $4 from s
     on conflict (suggestion_id, user_id) do update set vote = excluded.vote, created_at = now()`,
    [tripId, suggestionId, userId, vote, deadline],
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

// Membres actuels (propriétaire compris) : à partir de deux, le voyage est « de groupe » et le vote décide.
export async function countTripMembers(tripId: number): Promise<number> {
  const db = await getDb();
  const { rows } = await db.query<{ count: number }>(`select count(*)::int as count from (${MEMBERS}) mb`, [tripId]);
  return rows[0].count;
}

// Votes dont la fin est passée sans décision : décidés à la prochaine lecture du voyage.
export async function findExpiredVoteIds(tripId: number): Promise<number[]> {
  const db = await getDb();
  const { rows } = await db.query<{ id: number }>(
    "select id from trip_suggestion where trip_id = $1 and status = 'pending' and vote_deadline <= now() order by id",
    [tripId],
  );
  return rows.map((row) => row.id);
}

export type GroupVoteRow = {
  id: number;
  action: TripSuggestionAction;
  day: string;
  start_time: string;
  duration_minutes: number | null;
  title: string;
  category: TripItemCategory;
  target: { id: number; day: string; start_time: string; title: string } | null;
  // null : proposée par Biirbou.
  proposer: string | null;
  status: "pending" | "accepted" | "rejected";
  vote_deadline: string;
  decided_at: string | null;
  in_favor: number;
  against: number;
  mine: boolean | null;
};

// Votes en cours, puis ceux décidés depuis moins de `hours` heures (résultat visible par tous) ; voix des membres actuels.
export async function findGroupVotes(tripId: number, userId: string, hours: number): Promise<GroupVoteRow[]> {
  const db = await getDb();
  const { rows } = await db.query<GroupVoteRow>(
    `select s.id, s.action, to_char(s.day, 'YYYY-MM-DD') as day, to_char(s.start_time, 'HH24:MI') as start_time, s.duration_minutes,
       s.title, s.category, s.status, s.vote_deadline, s.decided_at, u.display_name as proposer,
       case when t.id is null then null else json_build_object(
         'id', t.id, 'day', to_char(t.day, 'YYYY-MM-DD'), 'start_time', to_char(t.start_time, 'HH24:MI'), 'title', t.title) end as target,
       (select count(*)::int from trip_suggestion_vote v where v.suggestion_id = s.id and v.vote and v.user_id in (${MEMBERS})) as in_favor,
       (select count(*)::int from trip_suggestion_vote v where v.suggestion_id = s.id and not v.vote and v.user_id in (${MEMBERS})) as against,
       (select v.vote from trip_suggestion_vote v where v.suggestion_id = s.id and v.user_id = $2) as mine
     from trip_suggestion s
     left join users u on u.id = s.proposer_id
     left join trip_item t on t.id = s.target_item_id and t.trip_id = s.trip_id
     where s.trip_id = $1 and s.vote_deadline is not null
       and (s.status = 'pending' or s.decided_at > now() - make_interval(hours => $3))
     order by s.status <> 'pending', s.vote_deadline, s.id`,
    [tripId, userId, hours],
  );
  return rows;
}

// Activités visées par un vote en cours : ni modifiées, ni supprimées, ni verrouillées d'ici la décision.
export async function findOpenVoteTargets(tripId: number): Promise<number[]> {
  const db = await getDb();
  const { rows } = await db.query<{ target_item_id: number }>(
    `select distinct target_item_id from trip_suggestion
     where trip_id = $1 and status = 'pending' and vote_deadline is not null and target_item_id is not null`,
    [tripId],
  );
  return rows.map((row) => row.target_item_id);
}

// Ajouts refusés par le vote du groupe depuis moins de `days` jours : ni reproposés, ni remis par Biirbou.
export async function findRefusedAdds(tripId: number, days: number): Promise<{ title: string; place_name: string | null }[]> {
  const db = await getDb();
  const { rows } = await db.query<{ title: string; place_name: string | null }>(
    `select title, place_name from trip_suggestion
     where trip_id = $1 and action = 'add' and status = 'rejected' and decided_at > now() - make_interval(days => $2)`,
    [tripId, days],
  );
  return rows;
}

// Jours concernés par une proposition en attente de CE voyage (le sien, et celui de l'activité visée) : fin de son vote.
// null : inconnue ou déjà décidée.
export async function findSuggestionDays(tripId: number, suggestionId: number): Promise<string[] | null> {
  const db = await getDb();
  const { rows } = await db.query<{ day: string; target_day: string | null }>(
    `select to_char(s.day, 'YYYY-MM-DD') as day, to_char(t.day, 'YYYY-MM-DD') as target_day
     from trip_suggestion s left join trip_item t on t.id = s.target_item_id and t.trip_id = s.trip_id
     where s.id = $2 and s.trip_id = $1 and s.status = 'pending'`,
    [tripId, suggestionId],
  );
  if (!rows[0]) return null;
  return rows[0].target_day ? [rows[0].day, rows[0].target_day] : [rows[0].day];
}

// Voyages de l'utilisateur (propriétaire ou membre) avec un vote fini pas encore décidé.
export async function findTripsWithExpiredVotes(userId: string): Promise<number[]> {
  const db = await getDb();
  const { rows } = await db.query<{ trip_id: number }>(
    `select distinct s.trip_id from trip_suggestion s
     join trip t on t.id = s.trip_id
     where s.status = 'pending' and s.vote_deadline <= now()
       and (t.user_id = $1 or exists (select 1 from trip_member m where m.trip_id = t.id and m.user_id = $1))`,
    [userId],
  );
  return rows.map((row) => row.trip_id);
}
