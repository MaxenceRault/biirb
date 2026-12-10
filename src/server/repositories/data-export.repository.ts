import "server-only";
import { getDb } from "@/server/infra/db";

// « Télécharger mes données » (portabilité, RGPD) : ce que le compte a saisi ou choisi, colonnes listées une à une
// (jamais l'empreinte du mot de passe, ni l'empreinte ou l'aperçu de l'email d'un paiement, ni un identifiant interne).
export async function findUserDataExport(userId: string) {
  const db = await getDb();
  const rows = (sql: string) => db.query(sql, [userId]).then((result) => result.rows);
  const [account, travelProfile, stories, comments, likes, saved, collections, trips, expenses, tripPasses, donations, tickets] =
    await Promise.all([
      rows(
        `select username, display_name, email, location, avatar_url, created_at, locale, role, displayed_badge, is_private, show_saved,
           ai_inspiration, bio, links, creator_since, terms_version, terms_accepted_at
         from users where id = $1`,
      ),
      rows("select archetype_ids, place_ids, style, updated_at from user_travel_profile where user_id = $1"),
      rows(
        `select slug, title, short_description, long_description, destination_country_code, destination_place_id, start_date, end_date,
           created_at, is_hidden, photo_url, body_photo_urls
         from post where author_id = $1 order by created_at`,
      ),
      rows(
        `select p.slug as post, c.content, c.created_at from post_comment c join post p on p.id = c.post_id
         where c.author_id = $1 order by c.created_at`,
      ),
      rows("select p.slug as post, l.created_at from post_like l join post p on p.id = l.post_id where l.user_id = $1 order by l.created_at"),
      rows("select p.slug as post, s.created_at from post_save s join post p on p.id = s.post_id where s.user_id = $1 order by s.created_at"),
      rows(
        `select c.name, c.created_at,
           coalesce(json_agg(p.slug order by i.added_at) filter (where p.id is not null), '[]') as posts
         from post_collection c
         left join post_collection_item i on i.collection_id = c.id
         left join post p on p.id = i.post_id
         where c.user_id = $1
         group by c.id order by c.created_at`,
      ),
      // Voyages dont le compte est propriétaire ou membre : programme commun, et son propre carnet.
      rows(
        `select t.public_id as id, t.title, t.start_date, t.end_date, t.created_at, t.instructions, t.notes,
           case when t.user_id = $1 then 'owner' else m.role::text end as role,
           coalesce((select json_agg(json_build_object(
               'day', to_char(i.day, 'YYYY-MM-DD'), 'start_time', to_char(i.start_time, 'HH24:MI'), 'duration_minutes', i.duration_minutes,
               'title', i.title, 'description', i.description, 'category', i.category, 'note', i.note
             ) order by i.day, i.start_time, i.id)
            from trip_item i where i.trip_id = t.id), '[]') as items,
           (select j.changes from trip_journal j where j.trip_id = t.id and j.user_id = $1) as my_journal
         from trip t
         left join trip_member m on m.trip_id = t.id and m.user_id = $1
         where t.user_id = $1 or m.user_id is not null
         order by t.start_date, t.id`,
      ),
      // Dépenses payées par le compte, tous voyages confondus.
      rows(
        `select t.public_id as trip, e.title, e.amount_minor, e.currency, e.spent_on, e.category, e.is_reimbursement, e.created_at
         from trip_expense e
         join trip t on t.id = e.trip_id
         join trip_participant p on p.id = e.paid_by
         where p.user_id = $1
         order by e.spent_on, e.id`,
      ),
      rows(
        `select created_at, amount, currency, is_activated, expires_at, refunded_at, revoked_at, sales_terms_version, withdrawal_waived_at
         from trip_pass where user_id = $1 order by created_at`,
      ),
      rows("select amount, currency, created_at, refunded_at from patron_donation where user_id = $1 order by created_at"),
      rows("select subject, message, category, status, created_at from support_ticket where user_id = $1 order by created_at"),
    ]);
  if (!account[0]) return null;
  return {
    account: account[0],
    travelProfile: travelProfile[0] ?? null,
    stories,
    comments,
    likes,
    saved,
    collections,
    trips,
    expenses,
    tripPasses,
    donations,
    tickets,
  };
}
