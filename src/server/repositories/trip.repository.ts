import "server-only";
import type { PoolClient } from "pg";
import { getDb } from "@/server/infra/db";
import { archetypeLabelSql } from "@/server/repositories/archetype.repository";
import {
  TRIP_UNDO_HOURS,
  type TripItemCategory,
  type TripItemColor,
  type TripPlanChangeKind,
  type TripPreferences,
  type TripSuggestionAction,
} from "@/schemas/trip.schema";
import type { TripAccessRole } from "@/schemas/trip-share.schema";

export type TripSummary = {
  // Identifiant public (UUID) : la clé interne ne sort jamais du serveur.
  id: string;
  title: string;
  destination_country_code: string;
  // Lieu GeoNames de la première étape (src/server/places) ; null : voyage créé avant la migration, pays seul.
  destination_place_id: number | null;
  start_date: string;
  end_date: string;
  archetype: { slug: string; label: string };
  item_count: number;
  // Nombre d'étapes (trip_destination) : la première est destination_*.
  destination_count: number;
  created_at: string;
  // Voyages partagés : le rôle de l'utilisateur et le propriétaire.
  role: TripAccessRole;
  owner_name: string;
};

// Étape : lieu GeoNames (ville, région, île ou pays) ; place_id null : ancienne étape non convertie, le pays fait foi.
export type TripDestinationRow = { country_code: string; place_id: number | null };

export type TripRow = Omit<TripSummary, "item_count" | "role" | "owner_name"> & {
  user_id: string;
  archetype_id: number;
  budget_lodging: number;
  budget_transit: number;
  budget_dining: number;
  budget_activities: number;
  budget_target: number | null;
  source_post_count: number;
  generated_at: string | null;
  season_note: string | null;
  // Étapes choisies, dans l'ordre de saisie.
  destinations: TripDestinationRow[];
  instructions: string | null;
  traveler_count: number;
  // Curseurs « Affinez vos envies » (-2 à +2 ; clé absente : peu importe).
  preferences: TripPreferences;
  // Mémoire du voyage (contraintes retenues par Biirbou), null : rien retenu.
  memory: string | null;
  // Bloc-notes des voyageurs (jamais envoyé à Biirbou), null : vide.
  notes: string | null;
  // Villes où séjourne le voyageur (carte) : vide pour un voyage généré avant la carte.
  stops: TripStopRow[];
  // Ville (lieu GeoNames) de chaque jour : vide pour un voyage généré avant (la carte devine alors dans le texte).
  days: TripDayRow[];
  // Verrouillage optimiste du titre et du budget (If-Match).
  version: number;
  // Récit d'origine (#85), null : aucun, ou récit supprimé, masqué ou en attente de modération.
  source_post: { id: number; slug: string; title: string } | null;
};

export type TripStopRow = { name: string; country_code: string; latitude: number; longitude: number; start_day: string; end_day: string };

export type TripItemRow = {
  id: number;
  day: string;
  start_time: string;
  // Durée estimée sur place, en minutes (null : inconnue, activité créée avant).
  duration_minutes: number | null;
  title: string;
  description: string | null;
  category: TripItemCategory;
  // null : couleur de la catégorie.
  color: TripItemColor | null;
  // Proposée par Biirbou ou saisie à la main.
  origin: TripItemOrigin;
  // Nom du lieu donné par Biirbou (« Meiji Jingu »), cherché pour les temps de trajet ; null : pas de lieu précis.
  place_name: string | null;
  // En extérieur (alerte météo) : donnée par Biirbou, corrigeable à la main ; null : inconnu, jamais d'alerte.
  outdoor: boolean | null;
  // Note des voyageurs (lien, rendez-vous…), jamais envoyée à Biirbou ; null : aucune.
  note: string | null;
  source_post: { id: number; title: string; slug: string } | null;
  // « Garder cette activité » : Biirbou ne la modifie ni ne la supprime jamais.
  pinned: boolean;
  // Verrouillage optimiste (If-Match) : incrémentée à chaque modification.
  version: number;
};

export type TripItemOrigin = "ai" | "manual";

export type TripTaskRow = { id: number; label: string; detail: string | null; done: boolean };

export type NewTrip = {
  user_id: string;
  title: string;
  // Toutes les étapes, dans l'ordre (trip_destination) ; la première est encore recopiée dans trip.destination_*.
  destinations: TripDestinationRow[];
  start_date: string;
  end_date: string;
  archetype_id: number;
  instructions: string | null;
  traveler_count: number;
  preferences: TripPreferences;
  // « Reprendre ce voyage » (#85) : récit d'origine, null sinon.
  source_post_id: number | null;
};

export type TripPlan = {
  items: {
    day: string;
    start_time: string;
    duration_minutes: number | null;
    title: string;
    description: string | null;
    category: TripItemCategory;
    source_post_id: number | null;
    place_name: string | null;
    outdoor: boolean | null;
  }[];
  tasks: { label: string; detail: string | null; done: boolean }[];
  budget: { lodging: number; transit: number; dining: number; activities: number };
  source_post_count: number;
  season_note: string | null;
  stops: TripStopRow[];
  // Ville (lieu GeoNames) de chaque jour, tirée des séjours : base de la carte et de la « ville du jour ».
  days: TripDayRow[];
};

export type TripDayRow = { day: string; place_id: number };

export type TripChanges = Partial<{
  title: string;
  memory: string | null;
  instructions: string | null;
  notes: string | null;
  budget_target: number | null;
  budget_lodging: number;
  budget_transit: number;
  budget_dining: number;
  budget_activities: number;
}>;

export type TripItemFields = {
  day: string;
  start_time: string;
  duration_minutes: number | null;
  title: string;
  description: string | null;
  category: TripItemCategory;
  outdoor?: boolean | null;
};

export type TripItemChanges = Partial<TripItemFields & { color: TripItemColor | null; origin: TripItemOrigin; pinned: boolean }>;

export type TripTaskChanges = Partial<{ label: string; done: boolean }>;

export type TripSuggestionStatus = "pending" | "accepted" | "rejected";

// update / delete : target = activité visée telle qu'elle est maintenant (null si supprimée entre-temps).
export type TripSuggestionRow = Omit<TripItemRow, "color" | "origin"> & {
  status: TripSuggestionStatus;
  action: TripSuggestionAction;
  target: { id: number; day: string; start_time: string; title: string } | null;
  // Vote du groupe : fin du vote (null : pas mise au vote) et moment de la décision (null : en attente ou plus applicable).
  vote_deadline: string | null;
  decided_at: string | null;
};

// Proposition d'une activité : mêmes champs que trip_item, plus l'action et l'activité visée.
export type TripProposal = TripItemFields & {
  source_post_id: number | null;
  place_name: string | null;
  outdoor: boolean | null;
  action: TripSuggestionAction;
  target_item_id: number | null;
};

export type TripMessageRow = {
  id: number;
  role: "user" | "assistant";
  content: string;
  off_topic: boolean;
  created_at: string;
  // Messages de l'utilisateur : qui l'a écrit (discussion partagée entre les membres).
  author: { id: string; display_name: string } | null;
  suggestions: TripSuggestionRow[];
  // Réponse de Biirbou : imprévu repéré (null : aucun) et activités touchées telles qu'elles étaient (item_id null :
  // supprimée depuis).
  disruption: {
    summary: string;
    duration: string | null;
    days: string[];
    impacted: { item_id: number | null; day: string; start_time: string; title: string; reason: string }[];
  } | null;
};

export type TripDisruptionRecord = {
  summary: string;
  duration: string | null;
  days: string[];
  impacted: { item_id: number; reason: string }[];
};

export type NewTripExchange = {
  user_content: string;
  assistant_content: string;
  off_topic: boolean;
  // vote_deadline : voyage de groupe, la proposition est mise au vote dès sa création.
  suggestions: (TripProposal & { vote_deadline: Date | null })[];
  disruption?: TripDisruptionRecord | null;
};

// Noms de colonnes issus de cette liste, jamais de l'entrée utilisateur.
const TRIP_COLUMNS = ["title", "memory", "instructions", "notes", "budget_target", "budget_lodging", "budget_transit", "budget_dining", "budget_activities"] as const;
const ITEM_COLUMNS = ["day", "start_time", "duration_minutes", "title", "description", "category", "color", "origin", "pinned", "outdoor"] as const;
const TASK_COLUMNS = ["label", "done"] as const;

// Première étape lue dans trip_destination : les colonnes trip.destination_* en double seront supprimées.
const FIRST_DESTINATION_COLUMNS = `(select d.country_code from trip_destination d where d.trip_id = t.id order by d.position limit 1) as destination_country_code,
  (select d.place_id from trip_destination d where d.trip_id = t.id order by d.position limit 1) as destination_place_id`;

// Fonction : libellé du type de récit dans la langue de chaque requête.
const tripSummaryColumns = () => `t.public_id as id, t.title, ${FIRST_DESTINATION_COLUMNS},
  t.start_date, t.end_date, json_build_object('slug', a.slug, 'label', ${archetypeLabelSql()}) as archetype, t.created_at,
  (select count(*)::int from trip_destination d where d.trip_id = t.id) as destination_count`;

// Postgres renvoie « HH:MM:SS ».
const ITEM_COLUMNS_SELECT = `i.id, i.day, to_char(i.start_time, 'HH24:MI') as start_time, i.duration_minutes, i.title, i.description, i.category, i.color, i.place_name, i.outdoor, i.note, i.origin, i.pinned, i.version,
  case when p.id is null then null else json_build_object('id', p.id, 'title', p.title, 'slug', p.slug) end as source_post`;

// Clé interne (suite du traitement) et identifiant public (renvoyé au client). Voyage et étapes dans une transaction.
export async function insertTrip(trip: NewTrip): Promise<{ id: number; publicId: string }> {
  const [first] = trip.destinations;
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ id: number; public_id: string }>(
      `insert into trip (user_id, title, destination_country_code, destination_place_id,
         start_date, end_date, archetype_id, instructions, traveler_count, preferences, source_post_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       returning id, public_id`,
      [
        trip.user_id,
        trip.title,
        first.country_code,
        first.place_id,
        trip.start_date,
        trip.end_date,
        trip.archetype_id,
        trip.instructions,
        trip.traveler_count,
        JSON.stringify(trip.preferences),
        trip.source_post_id,
      ],
    );
    await client.query(
      `insert into trip_destination (trip_id, position, country_code, place_id)
       select $1, position, country_code, place_id
         from unnest($2::char(2)[], $3::integer[]) with ordinality as d (country_code, place_id, position)`,
      [
        rows[0].id,
        trip.destinations.map((place) => place.country_code),
        trip.destinations.map((place) => place.place_id),
      ],
    );
    await client.query("commit");
    return { id: rows[0].id, publicId: rows[0].public_id };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// null : aucun voyage avec cet identifiant public.
export async function findTripInternalId(publicId: string): Promise<number | null> {
  const db = await getDb();
  const { rows } = await db.query<{ id: number }>("select id from trip where public_id = $1", [publicId]);
  return rows[0]?.id ?? null;
}

// Voyages créés par l'utilisateur et voyages dont il est membre.
export async function findTripsByUser(userId: string): Promise<TripSummary[]> {
  const db = await getDb();
  const { rows } = await db.query<TripSummary>(
    `select ${tripSummaryColumns()}, (select count(*)::int from trip_item i where i.trip_id = t.id) as item_count,
       case when t.user_id = $1 then 'owner' else m.role::text end as role, owner.display_name as owner_name
     from trip t
     join archetype a on a.id = t.archetype_id
     join users owner on owner.id = t.user_id
     left join trip_member m on m.trip_id = t.id and m.user_id = $1
     where t.user_id = $1 or m.user_id is not null
     order by t.start_date desc, t.id desc`,
    [userId],
  );
  return rows;
}

// Lieux des voyages terminés de l'utilisateur (créés ou rejoints) : villes du jour, sinon étapes choisies (« Ma carte
// du monde »). country_code : celui de l'étape (null pour une ville du jour, déduit du lieu).
export async function findVisitedPlaces(userId: string, beforeDay: string): Promise<{ place_id: number | null; country_code: string | null }[]> {
  const db = await getDb();
  const { rows } = await db.query<{ place_id: number | null; country_code: string | null }>(
    `with finished as (
       select t.id from trip t
       left join trip_member m on m.trip_id = t.id and m.user_id = $1
       where (t.user_id = $1 or m.user_id is not null) and t.end_date < $2
     )
     select distinct d.place_id, null::text as country_code from trip_day d join finished f on f.id = d.trip_id
     union
     select distinct td.place_id, td.country_code::text from trip_destination td join finished f on f.id = td.trip_id
     where not exists (select 1 from trip_day d where d.trip_id = td.trip_id)`,
    [userId, beforeDay],
  );
  return rows;
}

export async function findTripById(id: number): Promise<TripRow | null> {
  const db = await getDb();
  const { rows } = await db.query<TripRow>(
    `select ${tripSummaryColumns()}, t.user_id, t.archetype_id, t.budget_lodging, t.budget_transit, t.budget_dining,
       t.budget_activities, t.budget_target, t.source_post_count, t.generated_at, t.season_note, t.instructions, t.traveler_count, t.memory, t.notes, t.version, t.preferences,
       coalesce(
         (select json_agg(json_build_object('name', s.name, 'country_code', s.country_code, 'latitude', s.latitude,
                   'longitude', s.longitude, 'start_day', s.start_day, 'end_day', s.end_day) order by s.position)
            from trip_stop s where s.trip_id = t.id),
         '[]'
       ) as stops,
       coalesce(
         (select json_agg(json_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'place_id', d.place_id) order by d.day)
            from trip_day d where d.trip_id = t.id),
         '[]'
       ) as days,
       coalesce(
         (select json_agg(json_build_object('country_code', d.country_code, 'place_id', d.place_id) order by d.position)
            from trip_destination d where d.trip_id = t.id),
         '[]'
       ) as destinations,
       (select json_build_object('id', p.id, 'slug', p.slug, 'title', p.title) from post p
         where p.id = t.source_post_id and not p.is_hidden and not p.pending_review) as source_post
     from trip t join archetype a on a.id = t.archetype_id
     where t.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

// Résultat d'une écriture avec verrouillage optimiste : "conflict" = version attendue périmée, rien n'est modifié.
export type VersionedWrite = "done" | "not_found" | "conflict";
// locked : activité verrouillée (pinned), seul son déverrouillage est permis.
export type ItemWrite = VersionedWrite | "locked";

// expectedVersion absente : dernière écriture gagnante (aucun If-Match envoyé).
export async function updateTrip(id: number, changes: TripChanges, expectedVersion?: number): Promise<VersionedWrite> {
  const entries = TRIP_COLUMNS.filter((column) => changes[column] !== undefined).map((column) => [column, changes[column]] as const);
  if (entries.length === 0) return "done";
  // La mémoire (réécrite par Biirbou après chaque message), les envies et le bloc-notes ne rendent pas périmé un titre ou
  // un budget en cours de saisie.
  const bump = entries.some(([column]) => column !== "memory" && column !== "instructions" && column !== "notes");

  const db = await getDb();
  const versionParam = entries.length + 2;
  const { rowCount } = await db.query(
    `update trip set ${entries.map(([column], index) => `${column} = $${index + 2}`).join(", ")}${bump ? ", version = version + 1" : ""}
     where id = $1 and ($${versionParam}::int is null or version = $${versionParam})`,
    [id, ...entries.map(([, value]) => value), expectedVersion ?? null],
  );
  if (rowCount === 1) return "done";
  const { rowCount: exists } = await db.query("select 1 from trip where id = $1", [id]);
  return exists === 1 ? "conflict" : "not_found";
}

export async function deleteTrip(id: number) {
  const db = await getDb();
  await db.query("delete from trip where id = $1", [id]);
}

export async function findTripItems(tripId: number): Promise<TripItemRow[]> {
  const db = await getDb();
  const { rows } = await db.query<TripItemRow>(
    `select ${ITEM_COLUMNS_SELECT}
     from trip_item i left join post p on p.id = i.source_post_id
     where i.trip_id = $1
     order by i.day, i.start_time, i.id`,
    [tripId],
  );
  return rows;
}

export async function findTripTasks(tripId: number): Promise<TripTaskRow[]> {
  const db = await getDb();
  const { rows } = await db.query<TripTaskRow>(
    "select id, label, detail, done from trip_task where trip_id = $1 order by id",
    [tripId],
  );
  return rows;
}

// Une transaction : jamais de planning à moitié enregistré.
// record : re-génération (annulable) ; false à la création du voyage (rien à restaurer).
// keepBefore : pendant le voyage, les jours déjà passés ne sont jamais remplacés (activités et ville du jour).
export async function replaceTripPlan(tripId: number, plan: TripPlan, { record, keepBefore = null }: { record: boolean; keepBefore?: string | null }) {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const before = record ? await beginPlanChange(client, tripId, "regenerate") : null;
    // Activités gardées par le voyageur : jamais remplacées (le nouveau planning est construit autour).
    await client.query("delete from trip_item where trip_id = $1 and not pinned and ($2::date is null or day >= $2)", [tripId, keepBefore]);
    await client.query("delete from trip_task where trip_id = $1", [tripId]);
    await client.query("delete from trip_stop where trip_id = $1", [tripId]);
    await client.query("delete from trip_day where trip_id = $1 and ($2::date is null or day >= $2)", [tripId, keepBefore]);
    if (plan.days.length > 0) {
      await client.query("insert into trip_day (trip_id, day, place_id) select $1, * from unnest($2::date[], $3::integer[])", [
        tripId,
        plan.days.map((day) => day.day),
        plan.days.map((day) => day.place_id),
      ]);
    }

    if (plan.stops.length > 0) {
      await client.query(
        `insert into trip_stop (trip_id, position, name, country_code, latitude, longitude, start_day, end_day)
         select $1, position, name, country_code, latitude, longitude, start_day, end_day
           from unnest($2::varchar[], $3::char(2)[], $4::float8[], $5::float8[], $6::date[], $7::date[])
             with ordinality as s (name, country_code, latitude, longitude, start_day, end_day, position)`,
        [
          tripId,
          plan.stops.map((stop) => stop.name),
          plan.stops.map((stop) => stop.country_code),
          plan.stops.map((stop) => stop.latitude),
          plan.stops.map((stop) => stop.longitude),
          plan.stops.map((stop) => stop.start_day),
          plan.stops.map((stop) => stop.end_day),
        ],
      );
    }

    if (plan.items.length > 0) {
      await client.query(
        `insert into trip_item (trip_id, day, start_time, title, description, category, source_post_id, place_name, duration_minutes, outdoor)
         select $1, * from unnest($2::date[], $3::time[], $4::varchar[], $5::varchar[], $6::trip_item_category[], $7::int[], $8::varchar[], $9::smallint[],
           $10::boolean[])`,
        [
          tripId,
          plan.items.map((item) => item.day),
          plan.items.map((item) => item.start_time),
          plan.items.map((item) => item.title),
          plan.items.map((item) => item.description),
          plan.items.map((item) => item.category),
          plan.items.map((item) => item.source_post_id),
          plan.items.map((item) => item.place_name),
          plan.items.map((item) => item.duration_minutes),
          plan.items.map((item) => item.outdoor),
        ],
      );
    }

    if (plan.tasks.length > 0) {
      await client.query(
        `insert into trip_task (trip_id, label, detail, done)
         select $1, * from unnest($2::varchar[], $3::varchar[], $4::boolean[])`,
        [tripId, plan.tasks.map((task) => task.label), plan.tasks.map((task) => task.detail), plan.tasks.map((task) => task.done)],
      );
    }

    await client.query(
      `update trip set budget_lodging = $2, budget_transit = $3, budget_dining = $4, budget_activities = $5,
         source_post_count = $6, season_note = $7, generated_at = now(), version = version + 1
       where id = $1`,
      [tripId, plan.budget.lodging, plan.budget.transit, plan.budget.dining, plan.budget.activities, plan.source_post_count, plan.season_note],
    );
    if (before) await endPlanChange(client, tripId, "regenerate", before, null);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// Une transaction : le jour n'est jamais vidé si l'insertion échoue. Les autres jours et les activités gardées ne bougent pas.
export async function replaceTripDayItems(tripId: number, day: string, items: TripPlan["items"]) {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const before = await beginPlanChange(client, tripId, "regenerate_day");
    await client.query("delete from trip_item where trip_id = $1 and day = $2 and not pinned", [tripId, day]);
    if (items.length > 0) {
      await client.query(
        `insert into trip_item (trip_id, day, start_time, title, description, category, source_post_id, place_name, duration_minutes, outdoor)
         select $1, * from unnest($2::date[], $3::time[], $4::varchar[], $5::varchar[], $6::trip_item_category[], $7::int[], $8::varchar[], $9::smallint[],
           $10::boolean[])`,
        [
          tripId,
          items.map((item) => item.day),
          items.map((item) => item.start_time),
          items.map((item) => item.title),
          items.map((item) => item.description),
          items.map((item) => item.category),
          items.map((item) => item.source_post_id),
          items.map((item) => item.place_name),
          items.map((item) => item.duration_minutes),
          items.map((item) => item.outdoor),
        ],
      );
    }
    await endPlanChange(client, tripId, "regenerate_day", before, null);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// Réservations d'un document importé, à la création du voyage : saisies par le voyageur (manuel) et gardées (cadenas).
export async function insertPinnedTripItems(
  tripId: number,
  items: { day: string; start_time: string; duration_minutes: number | null; title: string; category: TripItemCategory }[],
) {
  if (items.length === 0) return;
  const db = await getDb();
  await db.query(
    `insert into trip_item (trip_id, day, start_time, title, category, duration_minutes, origin, pinned)
     select $1, day, start_time, title, category, duration_minutes, 'manual', true
       from unnest($2::date[], $3::time[], $4::varchar[], $5::trip_item_category[], $6::smallint[]) as i (day, start_time, title, category, duration_minutes)`,
    [
      tripId,
      items.map((item) => item.day),
      items.map((item) => item.start_time),
      items.map((item) => item.title),
      items.map((item) => item.category),
      items.map((item) => item.duration_minutes),
    ],
  );
}

export async function insertTripItem(tripId: number, item: TripItemFields): Promise<number> {
  const db = await getDb();
  const { rows } = await db.query<{ id: number }>(
    `insert into trip_item (trip_id, day, start_time, title, description, category, duration_minutes, outdoor, origin)
     values ($1, $2, $3, $4, $5, $6, $7, $8, 'manual')
     returning id`,
    [tripId, item.day, item.start_time, item.title, item.description, item.category, item.duration_minutes, item.outdoor ?? null],
  );
  return rows[0].id;
}

export async function updateTripItem(
  tripId: number,
  itemId: number,
  changes: TripItemChanges,
  expectedVersion?: number,
  unlessPinned = true,
): Promise<ItemWrite> {
  const entries = ITEM_COLUMNS.filter((column) => changes[column] !== undefined).map((column) => [column, changes[column]] as const);
  if (entries.length === 0) return "done";

  // Titre changé : le lieu et l'extérieur donnés par Biirbou ne correspondent plus (à droite du =, title est encore
  // l'ancien titre), sauf extérieur donné dans la même modification.
  const titleParam = entries.findIndex(([column]) => column === "title");
  const keep = (column: string) => `${column} = case when title = $${titleParam + 3}::varchar then ${column} end`;
  const resetOutdoor = !entries.some(([column]) => column === "outdoor");
  const placeReset = titleParam === -1 ? "" : `, ${keep("place_name")}${resetOutdoor ? `, ${keep("outdoor")}` : ""}`;
  const db = await getDb();
  const versionParam = entries.length + 3;
  const { rowCount } = await db.query(
    `update trip_item set ${entries.map(([column], index) => `${column} = $${index + 3}`).join(", ")}${placeReset}, version = version + 1
     where id = $1 and trip_id = $2 and ($${versionParam}::int is null or version = $${versionParam})${unlessPinned ? " and not pinned" : ""}`,
    [itemId, tripId, ...entries.map(([, value]) => value), expectedVersion ?? null],
  );
  return rowCount === 1 ? "done" : itemWriteFailure(tripId, itemId);
}

// Note d'une activité : ni version (pas un changement du programme), ni verrou (une réservation gardée a souvent besoin
// d'un code ou d'un lien), ni gel du voyage.
export async function updateTripItemNote(tripId: number, itemId: number, note: string | null): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query("update trip_item set note = $3 where id = $1 and trip_id = $2", [itemId, tripId, note]);
  return rowCount === 1;
}

export async function deleteTripItem(tripId: number, itemId: number, expectedVersion?: number): Promise<ItemWrite> {
  const db = await getDb();
  const { rowCount } = await db.query(
    "delete from trip_item where id = $1 and trip_id = $2 and ($3::int is null or version = $3) and not pinned",
    [itemId, tripId, expectedVersion ?? null],
  );
  return rowCount === 1 ? "done" : itemWriteFailure(tripId, itemId);
}

// Aucune ligne touchée : activité disparue, verrouillée, ou modifiée par un autre membre depuis la version attendue.
async function itemWriteFailure(tripId: number, itemId: number): Promise<ItemWrite> {
  const db = await getDb();
  const { rows } = await db.query<{ pinned: boolean }>("select pinned from trip_item where id = $1 and trip_id = $2", [itemId, tripId]);
  if (!rows[0]) return "not_found";
  return rows[0].pinned ? "locked" : "conflict";
}

// Titre d'une activité (texte des notifications), lu avant sa suppression.
export async function findTripItemTitle(tripId: number, itemId: number): Promise<string | null> {
  const db = await getDb();
  const { rows } = await db.query<{ title: string }>("select title from trip_item where id = $1 and trip_id = $2", [itemId, tripId]);
  return rows[0]?.title ?? null;
}

export async function insertTripTask(tripId: number, label: string): Promise<number> {
  const db = await getDb();
  const { rows } = await db.query<{ id: number }>(
    "insert into trip_task (trip_id, label) values ($1, $2) returning id",
    [tripId, label],
  );
  return rows[0].id;
}

export async function updateTripTask(tripId: number, taskId: number, changes: TripTaskChanges): Promise<boolean> {
  const entries = TASK_COLUMNS.filter((column) => changes[column] !== undefined).map((column) => [column, changes[column]] as const);
  if (entries.length === 0) return true;

  const db = await getDb();
  const { rowCount } = await db.query(
    `update trip_task set ${entries.map(([column], index) => `${column} = $${index + 3}`).join(", ")}
     where id = $1 and trip_id = $2`,
    [taskId, tripId, ...entries.map(([, value]) => value)],
  );
  return rowCount === 1;
}

export async function deleteTripTask(tripId: number, taskId: number): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query("delete from trip_task where id = $1 and trip_id = $2", [taskId, tripId]);
  return rowCount === 1;
}

// Discussion sans plafond total : seulement les derniers messages (avant `before`), hasMore s'il en reste de plus anciens.
export const TRIP_MESSAGES_PAGE = 50;

export async function findTripMessages(tripId: number, before?: number): Promise<{ messages: TripMessageRow[]; hasMore: boolean }> {
  const db = await getDb();
  const { rows } = await db.query<TripMessageRow>(
    `select m.id, m.role, m.content, m.off_topic, m.created_at,
       case when u.id is null then null else json_build_object('id', u.id, 'display_name', u.display_name) end as author,
       coalesce(
         (select json_agg(json_build_object(
             'id', s.id, 'day', to_char(s.day, 'YYYY-MM-DD'), 'start_time', to_char(s.start_time, 'HH24:MI'), 'duration_minutes', s.duration_minutes,
             'title', s.title, 'description', s.description, 'category', s.category, 'status', s.status, 'action', s.action,
             'vote_deadline', s.vote_deadline, 'decided_at', s.decided_at,
             'source_post', case when p.id is null then null else json_build_object('id', p.id, 'title', p.title, 'slug', p.slug) end,
             'target', case when t.id is null then null else json_build_object(
               'id', t.id, 'day', to_char(t.day, 'YYYY-MM-DD'), 'start_time', to_char(t.start_time, 'HH24:MI'), 'title', t.title) end
           ) order by s.day, s.start_time, s.id)
          from trip_suggestion s
          left join post p on p.id = s.source_post_id
          left join trip_item t on t.id = s.target_item_id
          where s.message_id = m.id),
         '[]'
       ) as suggestions,
       case when m.disruption_summary is null then null else json_build_object(
         'summary', m.disruption_summary,
         'duration', m.disruption_duration,
         'days', (select coalesce(json_agg(to_char(d, 'YYYY-MM-DD') order by d), '[]') from unnest(m.disruption_days) d),
         'impacted', (select coalesce(json_agg(json_build_object(
             'item_id', x.item_id, 'day', to_char(x.day, 'YYYY-MM-DD'), 'start_time', to_char(x.start_time, 'HH24:MI'), 'title', x.title,
             'reason', x.reason
           ) order by x.day, x.start_time, x.id), '[]')
          from trip_message_impact x
          where x.message_id = m.id)
       ) end as disruption
     from trip_message m left join users u on u.id = m.author_id
     where m.trip_id = $1 and ($2::int is null or m.id < $2)
     order by m.id desc
     limit $3`,
    [tripId, before ?? null, TRIP_MESSAGES_PAGE + 1],
  );
  return { messages: rows.slice(0, TRIP_MESSAGES_PAGE).reverse(), hasMore: rows.length > TRIP_MESSAGES_PAGE };
}

// Activités touchées par le dernier imprévu repéré par Biirbou, s'il date de moins de `hours` heures (surlignées dans
// le planning).
export async function findRecentImpacts(tripId: number, hours: number): Promise<{ item_id: number; reason: string }[]> {
  const db = await getDb();
  const { rows } = await db.query<{ item_id: number; reason: string }>(
    `select x.item_id, x.reason from trip_message_impact x
     where x.item_id is not null and x.message_id = (
       select id from trip_message
       where trip_id = $1 and role = 'assistant' and disruption_summary is not null and created_at > now() - make_interval(hours => $2)
       order by id desc limit 1)`,
    [tripId, hours],
  );
  return rows;
}


// Une transaction : jamais de question sans sa réponse.
export async function insertTripExchange(tripId: number, authorId: string, exchange: NewTripExchange) {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    await client.query(
      `insert into trip_message (trip_id, role, content, off_topic, author_id) values ($1, 'user', $2, $3, $4)`,
      [tripId, exchange.user_content, exchange.off_topic, authorId],
    );
    const { disruption } = exchange;
    const { rows } = await client.query<{ id: number }>(
      `insert into trip_message (trip_id, role, content, off_topic, disruption_summary, disruption_duration, disruption_days)
       values ($1, 'assistant', $2, $3, $4, $5, $6::date[]) returning id`,
      [tripId, exchange.assistant_content, exchange.off_topic, disruption?.summary ?? null, disruption?.duration ?? null, disruption?.days ?? null],
    );
    // Activités de ce voyage uniquement (revérifié ici aussi : jointure sur trip_item du même voyage).
    if (disruption && disruption.impacted.length > 0) {
      await client.query(
        `insert into trip_message_impact (message_id, item_id, day, start_time, title, reason)
         select $1, i.id, i.day, i.start_time, i.title, k.reason from unnest($3::int[], $4::varchar[]) as k (item_id, reason)
         join trip_item i on i.id = k.item_id and i.trip_id = $2`,
        [rows[0].id, tripId, disruption.impacted.map((item) => item.item_id), disruption.impacted.map((item) => item.reason)],
      );
    }

    const { suggestions } = exchange;
    if (suggestions.length > 0) {
      await client.query(
        `insert into trip_suggestion (trip_id, message_id, day, start_time, title, description, category, source_post_id, action, target_item_id,
           place_name, duration_minutes, outdoor, vote_deadline)
         select $1, $2, * from unnest($3::date[], $4::time[], $5::varchar[], $6::varchar[], $7::trip_item_category[], $8::int[],
           $9::trip_suggestion_action[], $10::int[], $11::varchar[], $12::smallint[], $13::boolean[], $14::timestamptz[])`,
        [
          tripId,
          rows[0].id,
          suggestions.map((item) => item.day),
          suggestions.map((item) => item.start_time),
          suggestions.map((item) => item.title),
          suggestions.map((item) => item.description),
          suggestions.map((item) => item.category),
          suggestions.map((item) => item.source_post_id),
          suggestions.map((item) => item.action),
          suggestions.map((item) => item.target_item_id),
          suggestions.map((item) => item.place_name),
          suggestions.map((item) => item.duration_minutes),
          suggestions.map((item) => item.outdoor),
          suggestions.map((item) => item.vote_deadline),
        ],
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// Acceptée, la proposition est appliquée au planning (ajout, modification ou suppression).
// "outdated" : l'activité visée n'existe plus, la proposition est classée refusée. false : déjà traitée ou d'un autre voyage.
// lockedBefore : pendant le voyage, rien ne change sur un jour déjà passé (proposition alors périmée).
export async function answerTripSuggestion(tripId: number, suggestionId: number, accepted: boolean, lockedBefore: string | null): Promise<boolean | "outdated"> {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ action: TripSuggestionAction; target_item_id: number | null }>(
      `update trip_suggestion set status = $3 where id = $1 and trip_id = $2 and status = 'pending'
       returning action, target_item_id`,
      [suggestionId, tripId, accepted ? "accepted" : "rejected"],
    );
    const suggestion = rows[0];
    if (!suggestion) {
      await client.query("rollback");
      return false;
    }

    if (accepted) {
      const before = await beginPlanChange(client, tripId, "suggestion");
      const applied = await applySuggestion(client, tripId, suggestionId, suggestion, lockedBefore);
      if (!applied) {
        await client.query("update trip_suggestion set status = 'rejected' where id = $1", [suggestionId]);
        await client.query("commit");
        return "outdated";
      }
      await endPlanChange(client, tripId, "suggestion", before, suggestionId);
    }
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// « Tout accepter » : les propositions en attente d'une réponse de Biirbou, en une transaction et un seul changement
// annulable. Une proposition périmée (activité disparue ou gardée depuis) est refusée, les autres sont appliquées.
// null : aucune proposition en attente ; sinon le nombre appliqué (0 : toutes périmées).
export async function acceptMessageSuggestions(tripId: number, messageId: number, lockedBefore: string | null): Promise<number | null> {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const before = await beginPlanChange(client, tripId, "suggestion");
    const { rows } = await client.query<{ id: number; action: TripSuggestionAction; target_item_id: number | null }>(
      `select id, action, target_item_id from trip_suggestion
       where trip_id = $1 and message_id = $2 and status = 'pending'
       order by id for update`,
      [tripId, messageId],
    );
    if (rows.length === 0) {
      await client.query("rollback");
      return null;
    }
    const applied: number[] = [];
    for (const suggestion of rows) {
      const ok = await applySuggestion(client, tripId, suggestion.id, suggestion, lockedBefore);
      await client.query("update trip_suggestion set status = $2 where id = $1", [suggestion.id, ok ? "accepted" : "rejected"]);
      if (ok) applied.push(suggestion.id);
    }
    if (applied.length > 0) await endPlanChange(client, tripId, "suggestion", before, null, applied);
    await client.query("commit");
    return applied.length;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export type VoteTally = { members: number; in_favor: number; against: number; owner_vote: boolean | null; expired: boolean };
export type VoteOutcome = { outcome: "accepted" | "rejected" | "outdated"; title: string };

// Proposition d'un membre dans un voyage de groupe, mise au vote avec sa voix « pour ».
export async function insertMemberProposal(tripId: number, proposerId: string, proposal: TripProposal, voteDeadline: Date): Promise<number> {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ id: number }>(
      `insert into trip_suggestion (trip_id, proposer_id, day, start_time, title, description, category, source_post_id, action, target_item_id,
         place_name, duration_minutes, outdoor, vote_deadline)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       returning id`,
      [
        tripId,
        proposerId,
        proposal.day,
        proposal.start_time,
        proposal.title,
        proposal.description,
        proposal.category,
        proposal.source_post_id,
        proposal.action,
        proposal.target_item_id,
        proposal.place_name,
        proposal.duration_minutes,
        proposal.outdoor,
        voteDeadline,
      ],
    );
    await client.query("insert into trip_suggestion_vote (suggestion_id, user_id, vote) values ($1, $2, true)", [rows[0].id, proposerId]);
    await client.query("commit");
    return rows[0].id;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// Décision d'un vote ouvert, proposition verrouillée : deux lectures simultanées ne décident jamais deux fois. decide :
// règle du service (null : pas encore décidé), appliquée aux voix des membres actuels. Adoptée : appliquée au planning
// dans la même transaction ; "outdated" si elle ne s'applique plus (activité disparue, gardée, jour passé).
export async function settleSuggestionVote(
  tripId: number,
  suggestionId: number,
  decide: (tally: VoteTally) => boolean | null,
  lockedBefore: string | null,
): Promise<VoteOutcome | null> {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    const { rows } = await client.query<{ action: TripSuggestionAction; target_item_id: number | null; title: string; expired: boolean }>(
      `select action, target_item_id, title, vote_deadline <= now() as expired from trip_suggestion
       where id = $1 and trip_id = $2 and status = 'pending' and vote_deadline is not null
       for update`,
      [suggestionId, tripId],
    );
    const suggestion = rows[0];
    if (!suggestion) {
      await client.query("rollback");
      return null;
    }
    const { rows: tallies } = await client.query<Omit<VoteTally, "expired">>(
      `with members as (select t.user_id from trip t where t.id = $2 union select m.user_id from trip_member m where m.trip_id = $2)
       select (select count(*)::int from members) as members,
         (count(*) filter (where v.vote))::int as in_favor,
         (count(*) filter (where not v.vote))::int as against,
         bool_or(v.vote) filter (where v.user_id = (select t.user_id from trip t where t.id = $2)) as owner_vote
       from trip_suggestion_vote v
       where v.suggestion_id = $1 and v.user_id in (select user_id from members)`,
      [suggestionId, tripId],
    );
    const accepted = decide({ ...tallies[0], expired: suggestion.expired });
    if (accepted === null) {
      await client.query("rollback");
      return null;
    }
    const finish = (status: TripSuggestionStatus, decided: boolean) =>
      client.query(`update trip_suggestion set status = $2, decided_at = ${decided ? "now()" : "null"} where id = $1`, [suggestionId, status]);
    if (!accepted) {
      await finish("rejected", true);
      await client.query("commit");
      return { outcome: "rejected", title: suggestion.title };
    }
    const before = await beginPlanChange(client, tripId, "suggestion");
    if (!(await applySuggestion(client, tripId, suggestionId, suggestion, lockedBefore))) {
      await finish("rejected", false);
      await client.query("commit");
      return { outcome: "outdated", title: suggestion.title };
    }
    await endPlanChange(client, tripId, "suggestion", before, suggestionId);
    await finish("accepted", true);
    await client.query("commit");
    return { outcome: "accepted", title: suggestion.title };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// L'activité visée doit appartenir au même voyage (la proposition vient de l'IA : jamais d'id d'un autre voyage).
async function applySuggestion(
  client: PoolClient,
  tripId: number,
  suggestionId: number,
  { action, target_item_id: targetId }: { action: TripSuggestionAction; target_item_id: number | null },
  lockedBefore: string | null,
): Promise<boolean> {
  // Proposition d'un membre (voyage de groupe) : saisie à la main, l'activité reste « manuel » une fois votée.
  if (action === "add") {
    const { rowCount } = await client.query(
      `insert into trip_item (trip_id, day, start_time, title, description, category, source_post_id, place_name, duration_minutes, outdoor, origin)
       select trip_id, day, start_time, title, description, category, source_post_id, place_name, duration_minutes, outdoor,
         (case when proposer_id is null then 'ai' else 'manual' end)::trip_item_origin
       from trip_suggestion where id = $1 and ($2::date is null or day >= $2)`,
      [suggestionId, lockedBefore],
    );
    return rowCount === 1;
  }
  if (targetId === null) return false;
  // Épinglée depuis la proposition : le voyageur la garde, la proposition est périmée.
  if (action === "delete") {
    const { rowCount } = await client.query(
      "delete from trip_item where id = $1 and trip_id = $2 and not pinned and ($3::date is null or day >= $3)",
      [targetId, tripId, lockedBefore],
    );
    return rowCount === 1;
  }
  const { rowCount } = await client.query(
    `update trip_item i
     set day = s.day, start_time = s.start_time, duration_minutes = s.duration_minutes, title = s.title, description = s.description, category = s.category,
       source_post_id = s.source_post_id, place_name = s.place_name, outdoor = s.outdoor,
       origin = (case when s.proposer_id is null then 'ai' else 'manual' end)::trip_item_origin, version = i.version + 1
     from trip_suggestion s
     where s.id = $1 and i.id = $2 and i.trip_id = $3 and not i.pinned
       and ($4::date is null or (i.day >= $4 and s.day >= $4))`,
    [suggestionId, targetId, tripId, lockedBefore],
  );
  return rowCount === 1;
}

// Historique des changements de Biirbou (trip_plan_change) : photo avant, empreinte après, restauration par « Annuler ».
// Empreinte : contenu seulement (jamais les ids ni les liens).
const PLAN_ITEMS = `coalesce((select json_agg(json_build_object('day', i.day, 'start_time', i.start_time, 'title', i.title,
    'description', i.description, 'category', i.category, 'source_post_id', i.source_post_id, 'color', i.color, 'origin', i.origin)
    order by i.day, i.start_time, i.title, i.description, i.category, i.color, i.source_post_id, i.origin)
  from trip_item i where i.trip_id = $1), '[]'::json)`;
// Photo : ids, version, lieu, trajets et épingle en plus (hors de l'empreinte : le lieu ne change qu'avec le titre, déjà
// dedans, ou par Biirbou ; épingler ne bloque pas l'annulation). Les ids rendent à « Annuler » les mêmes activités.
const PLAN_ITEMS_SNAPSHOT = `coalesce((select json_agg(json_build_object('id', i.id, 'version', i.version, 'day', i.day,
    'start_time', i.start_time, 'duration_minutes', i.duration_minutes, 'title', i.title, 'description', i.description, 'category', i.category,
    'source_post_id', i.source_post_id, 'color', i.color, 'origin', i.origin, 'place_name', i.place_name, 'outdoor', i.outdoor,
    'place_query', i.place_query, 'latitude', i.latitude, 'longitude', i.longitude, 'pinned', i.pinned, 'note', i.note)
    order by i.day, i.start_time, i.title, i.description, i.category, i.color, i.source_post_id, i.origin)
  from trip_item i where i.trip_id = $1), '[]'::json)`;
// Liens vers les activités (on delete set null) : propositions qui les visent et activités touchées par un imprévu.
const PLAN_LINKS = `json_build_object(
  'suggestions', coalesce((select json_agg(json_build_array(s.id, s.target_item_id))
    from trip_suggestion s where s.trip_id = $1 and s.target_item_id is not null), '[]'::json),
  'impacts', coalesce((select json_agg(json_build_array(m.id, m.item_id))
    from trip_message_impact m join trip_message msg on msg.id = m.message_id
    where msg.trip_id = $1 and m.item_id is not null), '[]'::json))`;
const PLAN_TASKS = `coalesce((select json_agg(json_build_object('label', t.label, 'detail', t.detail, 'done', t.done) order by t.id)
  from trip_task t where t.trip_id = $1), '[]'::json)`;
// Empreinte sans « fait » : cocher la checklist ne bloque pas l'annulation d'une re-génération.
const PLAN_TASK_LABELS = `coalesce((select json_agg(json_build_array(t.label, t.detail) order by t.id)
  from trip_task t where t.trip_id = $1), '[]'::json)`;
const PLAN_STOPS = `coalesce((select json_agg(json_build_object('position', s.position, 'name', s.name, 'country_code', s.country_code,
    'latitude', s.latitude, 'longitude', s.longitude, 'start_day', s.start_day, 'end_day', s.end_day) order by s.position)
  from trip_stop s where s.trip_id = $1), '[]'::json)`;
const PLAN_DAYS = `coalesce((select json_agg(json_build_object('day', d.day, 'place_id', d.place_id) order by d.day)
  from trip_day d where d.trip_id = $1), '[]'::json)`;
const PLAN_TRIP = `(select json_build_object('budget_lodging', t.budget_lodging, 'budget_transit', t.budget_transit,
    'budget_dining', t.budget_dining, 'budget_activities', t.budget_activities, 'source_post_count', t.source_post_count,
    'season_note', t.season_note, 'generated_at', t.generated_at)
  from trip t where t.id = $1)`;
const PLAN_TRIP_FINGERPRINT = `(select json_build_array(t.budget_lodging, t.budget_transit, t.budget_dining, t.budget_activities,
    t.source_post_count, t.season_note)
  from trip t where t.id = $1)`;

type Queryable = Pick<PoolClient, "query">;

// Proposition ou jour : les activités ; re-génération : tout ce qu'elle remplace (activités, checklist, séjours, budget).
async function readPlanState(db: Queryable, tripId: number, kind: TripPlanChangeKind): Promise<{ snapshot: unknown; fingerprint: string }> {
  const full = kind === "regenerate";
  const { rows } = await db.query<{ snapshot: unknown; fingerprint: string }>(
    `select json_build_object('items', ${PLAN_ITEMS_SNAPSHOT}, 'links', ${PLAN_LINKS}${full ? `, 'tasks', ${PLAN_TASKS}, 'stops', ${PLAN_STOPS}, 'days', ${PLAN_DAYS}, 'trip', ${PLAN_TRIP}` : ""}) as snapshot,
       md5(json_build_array(${PLAN_ITEMS}${full ? `, ${PLAN_TASK_LABELS}, ${PLAN_STOPS}, ${PLAN_TRIP_FINGERPRINT}` : ""})::text) as fingerprint`,
    [tripId],
  );
  return rows[0];
}

// Voyage verrouillé : un changement et une annulation du même voyage ne se croisent jamais.
async function beginPlanChange(client: PoolClient, tripId: number, kind: TripPlanChangeKind) {
  await client.query("select id from trip where id = $1 for update", [tripId]);
  return (await readPlanState(client, tripId, kind)).snapshot;
}

async function endPlanChange(
  client: PoolClient,
  tripId: number,
  kind: TripPlanChangeKind,
  snapshot: unknown,
  suggestionId: number | null,
  suggestionIds: number[] | null = null,
) {
  const { fingerprint } = await readPlanState(client, tripId, kind);
  // Au-delà du délai, plus rien n'est annulable : l'historique ne grossit pas.
  await client.query("delete from trip_plan_change where trip_id = $1 and created_at < now() - make_interval(hours => $2)", [tripId, TRIP_UNDO_HOURS]);
  await client.query(
    "insert into trip_plan_change (trip_id, kind, suggestion_id, suggestion_ids, snapshot, fingerprint) values ($1, $2, $3, $4, $5, $6)",
    [tripId, kind, suggestionId, suggestionIds, JSON.stringify(snapshot), fingerprint],
  );
}

type PlanChangeRow = {
  id: number;
  kind: TripPlanChangeKind;
  suggestion_id: number | null;
  suggestion_ids: number[] | null;
  fingerprint: string;
  created_at: string;
};

async function findLastPlanChange(db: Queryable, tripId: number): Promise<PlanChangeRow | null> {
  const { rows } = await db.query<PlanChangeRow>(
    `select id, kind, suggestion_id, suggestion_ids, fingerprint, created_at from trip_plan_change
     where trip_id = $1 and created_at >= now() - make_interval(hours => $2)
     order by id desc limit 1`,
    [tripId, TRIP_UNDO_HOURS],
  );
  return rows[0] ?? null;
}

// Dernier changement encore annulable : dans le délai, et planning inchangé depuis (sinon l'annuler effacerait ces modifications).
// count : propositions appliquées ensemble (« Tout accepter »), 1 sinon.
export async function findUndoablePlanChange(tripId: number): Promise<{ kind: TripPlanChangeKind; created_at: string; count: number } | null> {
  const db = await getDb();
  const change = await findLastPlanChange(db, tripId);
  if (!change) return null;
  const { fingerprint } = await readPlanState(db, tripId, change.kind);
  return fingerprint === change.fingerprint ? { kind: change.kind, created_at: change.created_at, count: change.suggestion_ids?.length ?? 1 } : null;
}

// "none" : rien à annuler (ou délai passé). "changed" : planning modifié à la main depuis, rien n'est restauré.
const SNAPSHOT_ITEMS = `select x.* from trip_plan_change c,
  jsonb_to_recordset(c.snapshot -> 'items')
    as x (id int, version int, day date, start_time time, duration_minutes smallint, title varchar, description varchar, category trip_item_category,
      source_post_id int, color varchar, origin trip_item_origin, place_name varchar, outdoor boolean, place_query varchar, latitude float8,
      longitude float8, pinned boolean, note varchar)
  where c.id = $2`;
// Durée hors de l'empreinte (PLAN_ITEMS) : une photo prise avant les durées reste annulable ; elle remet une durée vide.
// Note hors des champs restaurés : écrite par le voyageur, jamais effacée par « Annuler » ; une activité recréée retrouve la sienne.
const ITEM_FIELDS = "day, start_time, duration_minutes, title, description, category, source_post_id, color, origin, place_name, outdoor, place_query, latitude, longitude";
// Récit supprimé depuis : l'activité restaurée perd seulement son lien (comme le on delete set null de trip_item).
// Photo prise avant la provenance, le lieu ou l'épingle : origin absent = activité de Biirbou, sinon null / non gardée.
const SNAPSHOT_VALUES = `x.day, x.start_time, x.duration_minutes, x.title, x.description, x.category, (select p.id from post p where p.id = x.source_post_id),
  x.color, coalesce(x.origin, 'ai'), x.place_name, x.outdoor, x.place_query, x.latitude, x.longitude`;

// Remet les activités de la photo avec leurs ids : une proposition en attente ou un imprévu qui visait une activité la
// retrouve. Une activité encore là garde son épingle (choix du voyageur, jamais de Biirbou). Photo sans ids (prise avant
// ce changement) : activités recréées avec de nouveaux ids, comme avant.
async function restorePlanItems(client: PoolClient, tripId: number, changeId: number) {
  await client.query(
    `delete from trip_item i where i.trip_id = $1 and not exists (select 1 from (${SNAPSHOT_ITEMS}) x where x.id = i.id)`,
    [tripId, changeId],
  );
  await client.query(
    `update trip_item i set (${ITEM_FIELDS}) = (${SNAPSHOT_VALUES}), version = i.version + 1
     from (${SNAPSHOT_ITEMS}) x
     where i.id = x.id and i.trip_id = $1 and (${ITEM_FIELDS.replace(/(\w+)/g, "i.$1")}) is distinct from (${SNAPSHOT_VALUES})`,
    [tripId, changeId],
  );
  // Id jamais réutilisé par l'identité : une activité supprimée garde le sien, libre, et revient sous le même.
  await client.query(
    `insert into trip_item (id, trip_id, ${ITEM_FIELDS}, pinned, note, version) overriding system value
     select x.id, $1, ${SNAPSHOT_VALUES}, coalesce(x.pinned, false), x.note, coalesce(x.version, 0) + 1
     from (${SNAPSHOT_ITEMS}) x
     where x.id is not null and not exists (select 1 from trip_item i where i.id = x.id)`,
    [tripId, changeId],
  );
  await client.query(
    `insert into trip_item (trip_id, ${ITEM_FIELDS}, pinned)
     select $1, ${SNAPSHOT_VALUES}, coalesce(x.pinned, false) from (${SNAPSHOT_ITEMS}) x where x.id is null`,
    [tripId, changeId],
  );
  const links = (key: string) => `select (e ->> 0)::int as id, (e ->> 1)::int as item_id
    from trip_plan_change c, jsonb_array_elements(coalesce(c.snapshot -> 'links' -> '${key}', '[]'::jsonb)) e where c.id = $2`;
  await client.query(
    `update trip_suggestion s set target_item_id = l.item_id from (${links("suggestions")}) l
     where s.id = l.id and s.trip_id = $1 and s.target_item_id is null
       and exists (select 1 from trip_item i where i.id = l.item_id and i.trip_id = $1)`,
    [tripId, changeId],
  );
  await client.query(
    `update trip_message_impact m set item_id = l.item_id from (${links("impacts")}) l, trip_message msg
     where m.id = l.id and msg.id = m.message_id and msg.trip_id = $1 and m.item_id is null
       and exists (select 1 from trip_item i where i.id = l.item_id and i.trip_id = $1)`,
    [tripId, changeId],
  );
}

export async function undoLastPlanChange(tripId: number): Promise<"undone" | "none" | "changed" | "locked"> {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    await client.query("select id from trip where id = $1 for update", [tripId]);
    const change = await findLastPlanChange(client, tripId);
    if (!change) {
      await client.query("rollback");
      return "none";
    }
    if ((await readPlanState(client, tripId, change.kind)).fingerprint !== change.fingerprint) {
      await client.query("rollback");
      return "changed";
    }
    // Une activité verrouillée que l'annulation supprimerait ou changerait : rien n'est restauré.
    const { rowCount: locked } = await client.query(
      `select 1 from trip_item i where i.trip_id = $1 and i.pinned and not exists (
         select 1 from (${SNAPSHOT_ITEMS}) x
         where x.id = i.id and (${ITEM_FIELDS.replace(/(\w+)/g, "i.$1")}) is not distinct from (${SNAPSHOT_VALUES}))`,
      [tripId, change.id],
    );
    if (locked) {
      await client.query("rollback");
      return "locked";
    }

    await restorePlanItems(client, tripId, change.id);
    if (change.kind === "regenerate") {
      await client.query("delete from trip_task where trip_id = $1", [tripId]);
      await client.query(
        `insert into trip_task (trip_id, label, detail, done)
         select $1, x.label, x.detail, x.done
         from trip_plan_change c,
           rows from (jsonb_to_recordset(c.snapshot -> 'tasks') as (label varchar, detail varchar, done boolean))
             with ordinality as x (label, detail, done, n)
         where c.id = $2 order by x.n`,
        [tripId, change.id],
      );
      // Villes du jour d'avant la re-génération (photo plus ancienne sans « days » : rien à remettre).
      await client.query("delete from trip_day where trip_id = $1", [tripId]);
      await client.query(
        `insert into trip_day (trip_id, day, place_id)
         select $1, x.day, x.place_id
         from trip_plan_change c, jsonb_to_recordset(coalesce(c.snapshot -> 'days', '[]'::jsonb)) as x (day date, place_id integer)
         where c.id = $2`,
        [tripId, change.id],
      );
      await client.query("delete from trip_stop where trip_id = $1", [tripId]);
      await client.query(
        `insert into trip_stop (trip_id, position, name, country_code, latitude, longitude, start_day, end_day)
         select $1, x.position, x.name, x.country_code, x.latitude, x.longitude, x.start_day, x.end_day
         from trip_plan_change c,
           jsonb_to_recordset(c.snapshot -> 'stops')
             as x (position smallint, name varchar, country_code char(2), latitude float8, longitude float8, start_day date, end_day date)
         where c.id = $2`,
        [tripId, change.id],
      );
      await client.query(
        `update trip t set budget_lodging = x.budget_lodging, budget_transit = x.budget_transit, budget_dining = x.budget_dining,
           budget_activities = x.budget_activities, source_post_count = x.source_post_count, season_note = x.season_note,
           generated_at = x.generated_at, version = t.version + 1
         from trip_plan_change c,
           jsonb_to_record(c.snapshot -> 'trip')
             as x (budget_lodging int, budget_transit int, budget_dining int, budget_activities int, source_post_count int,
               season_note varchar, generated_at timestamptz)
         where c.id = $2 and t.id = $1`,
        [tripId, change.id],
      );
    }
    // La proposition annulée redevient une proposition en attente : l'utilisateur peut encore l'accepter plus tard.
    const suggestionIds = change.suggestion_ids ?? (change.suggestion_id === null ? [] : [change.suggestion_id]);
    if (suggestionIds.length > 0) {
      await client.query("update trip_suggestion set status = 'pending' where id = any($1::int[]) and trip_id = $2", [suggestionIds, tripId]);
    }
    await client.query("delete from trip_plan_change where id = $1", [change.id]);
    await client.query("commit");
    return "undone";
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// Logements du voyage, une ligne par nuit (bloc « Logement » de chaque journée).
export type TripLodgingRow = { day: string; title: string; address: string | null; url: string | null };

export async function findTripLodgings(tripId: number): Promise<TripLodgingRow[]> {
  const db = await getDb();
  const { rows } = await db.query<TripLodgingRow>(
    "select to_char(day, 'YYYY-MM-DD') as day, title, address, url from trip_lodging where trip_id = $1 order by day",
    [tripId],
  );
  return rows;
}

export async function upsertTripLodging(tripId: number, lodging: TripLodgingRow) {
  const db = await getDb();
  await db.query(
    `insert into trip_lodging (trip_id, day, title, address, url) values ($1, $2, $3, $4, $5)
     on conflict (trip_id, day) do update set title = excluded.title, address = excluded.address, url = excluded.url, updated_at = now()`,
    [tripId, lodging.day, lodging.title, lodging.address, lodging.url],
  );
}

export async function deleteTripLodging(tripId: number, day: string): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query("delete from trip_lodging where trip_id = $1 and day = $2", [tripId, day]);
  return rowCount === 1;
}

// Villes du jour d'un document importé (création du voyage, avant ou sans séjours de Biirbou) : remplacent celles
// tirées de la génération pour ces jours-là.
export async function upsertTripDays(tripId: number, days: TripDayRow[]) {
  if (days.length === 0) return;
  const db = await getDb();
  await db.query(
    `insert into trip_day (trip_id, day, place_id) select $1, * from unnest($2::date[], $3::integer[])
     on conflict (trip_id, day) do update set place_id = excluded.place_id`,
    [tripId, days.map((day) => day.day), days.map((day) => day.place_id)],
  );
}

export type TripDayAnecdoteRow = { day: string; text: string; item_id: number | null; item_title: string | null; place_id: number | null };

export async function findDayAnecdotes(tripId: number): Promise<TripDayAnecdoteRow[]> {
  const db = await getDb();
  const { rows } = await db.query<TripDayAnecdoteRow>(
    "select to_char(day, 'YYYY-MM-DD') as day, text, item_id, item_title, place_id from trip_day_anecdote where trip_id = $1",
    [tripId],
  );
  return rows;
}

// Anecdotes écrites par Biirbou : rattachées à l'activité du même jour et du même titre (sinon item_id null : périmée)
// et à la ville du jour actuelle ; remplacent celles de ces jours-là.
export async function saveDayAnecdotes(tripId: number, anecdotes: { day: string; text: string; item_title: string | null }[]) {
  if (anecdotes.length === 0) return;
  const db = await getDb();
  await db.query(
    `insert into trip_day_anecdote (trip_id, day, text, item_title, item_id, place_id)
     select $1, a.day, a.text, a.item_title,
       (select i.id from trip_item i where i.trip_id = $1 and i.day = a.day and i.title = a.item_title order by i.id limit 1),
       (select d.place_id from trip_day d where d.trip_id = $1 and d.day = a.day)
     from unnest($2::date[], $3::varchar[], $4::varchar[]) as a (day, text, item_title)
     on conflict (trip_id, day) do update
       set text = excluded.text, item_title = excluded.item_title, item_id = excluded.item_id, place_id = excluded.place_id, created_at = now()`,
    [tripId, anecdotes.map((entry) => entry.day), anecdotes.map((entry) => entry.text), anecdotes.map((entry) => entry.item_title)],
  );
}
