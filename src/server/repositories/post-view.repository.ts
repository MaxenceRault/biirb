import "server-only";
import { getDb } from "@/server/infra/db";

// Vues des récits : un compteur par récit et par jour (heure de Paris), jamais d'IP ni d'identifiant de lecteur.

// Récit visible seulement (ni masqué, ni en attente de validation) ; lecteur connecté qui en est l'auteur : pas comptée.
export async function recordPostView(postId: number, viewerId: string | null) {
  const db = await getDb();
  await db.query(
    `insert into post_view_daily (post_id, day, views)
     select p.id, (now() at time zone 'Europe/Paris')::date, 1 from post p
     where p.id = $1 and not p.is_hidden and not p.pending_review and ($2::uuid is null or p.author_id <> $2)
     on conflict (post_id, day) do update set views = post_view_daily.views + 1`,
    [postId, viewerId],
  );
}

export type StoryViews = { id: number; title: string; slug: string; views_30d: number; views_total: number };

// Statistiques d'un auteur : ses récits visibles, du plus vu sur 30 jours au moins vu.
export async function findAuthorViews(authorId: string, limit: number): Promise<StoryViews[]> {
  const db = await getDb();
  const { rows } = await db.query<StoryViews>(
    `select p.id, p.title, p.slug,
       coalesce(sum(v.views) filter (where v.day > (now() at time zone 'Europe/Paris')::date - 30), 0)::int as views_30d,
       coalesce(sum(v.views), 0)::int as views_total
     from post p left join post_view_daily v on v.post_id = p.id
     where p.author_id = $1 and not p.is_hidden and not p.pending_review
     group by p.id order by views_30d desc, views_total desc, p.created_at desc
     limit $2`,
    [authorId, limit],
  );
  return rows;
}
