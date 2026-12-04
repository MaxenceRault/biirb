import "server-only";
import type { TripPreferences } from "@/schemas/trip.schema";
import { getDb } from "@/server/infra/db";
import { archetypeLabelSql } from "@/server/repositories/archetype.repository";

export type TravelProfileRow = {
  // Types de récit encore actifs, dans la langue de la requête.
  interests: { id: number; slug: string; label: string }[];
  place_ids: number[];
  style: TripPreferences;
};

// null : envies jamais enregistrées.
export async function findTravelProfile(userId: string): Promise<TravelProfileRow | null> {
  const db = await getDb();
  const { rows } = await db.query<TravelProfileRow>(
    `select coalesce(
         (select json_agg(json_build_object('id', a.id, 'slug', a.slug, 'label', ${archetypeLabelSql()}) order by array_position(p.archetype_ids, a.id))
            from archetype a where a.id = any(p.archetype_ids) and a.is_active),
         '[]'
       ) as interests,
       p.place_ids, p.style
     from user_travel_profile p
     where p.user_id = $1`,
    [userId],
  );
  return rows[0] ?? null;
}

// Envies enregistrées = parcours d'accueil fait, dans la même requête.
export async function upsertTravelProfile(userId: string, profile: { archetype_ids: number[]; place_ids: number[]; style: TripPreferences }) {
  const db = await getDb();
  await db.query(
    `with saved as (
       insert into user_travel_profile (user_id, archetype_ids, place_ids, style)
       values ($1, $2, $3, $4)
       on conflict (user_id) do update
         set archetype_ids = excluded.archetype_ids, place_ids = excluded.place_ids, style = excluded.style, updated_at = now()
     )
     update users set onboarding_done = true where id = $1 and not onboarding_done`,
    [userId, profile.archetype_ids, profile.place_ids, JSON.stringify(profile.style)],
  );
}

// Compte inconnu : null.
export async function findOnboardingDone(userId: string): Promise<boolean | null> {
  const db = await getDb();
  const { rows } = await db.query<{ onboarding_done: boolean }>("select onboarding_done from users where id = $1", [userId]);
  return rows[0]?.onboarding_done ?? null;
}

export async function markOnboardingDone(userId: string) {
  const db = await getDb();
  await db.query("update users set onboarding_done = true where id = $1 and not onboarding_done", [userId]);
}
