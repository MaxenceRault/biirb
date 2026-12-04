import "server-only";
import { getDb } from "@/server/infra/db";

export type CampaignRow = {
  id: number;
  name: string;
  starts_at: string;
  ends_at: string;
  pass_count: number;
  pass_expires_at: string | null;
  created_at: string;
  // Comptes crédités, pass donnés et pass déjà activés sur un voyage.
  accounts: number;
  passes: number;
  activated: number;
};

const PARIS_DAY_START = (param: string) => `(${param}::date::timestamp at time zone 'Europe/Paris')`;
const PARIS_DAY_END = (param: string) => `((${param}::date + 1)::timestamp at time zone 'Europe/Paris')`;

export type NewCampaign = {
  name: string;
  startsOn: string;
  endsOn: string;
  passCount: number;
  passExpiresOn: string | null;
  createdBy: string;
};

// "overlap" : une autre campagne couvre déjà une partie de la période (contrainte d'exclusion de la base) ; "invalid" :
// période déjà finie (dernier jour passé à Paris).
// Commence aujourd'hui : à partir de maintenant, jamais rétroactif (les comptes créés plus tôt n'ont rien reçu).
export async function insertCampaign(campaign: NewCampaign): Promise<number | "overlap" | "invalid"> {
  const db = await getDb();
  try {
    const { rows } = await db.query<{ id: number }>(
      `insert into pass_campaign (name, starts_at, ends_at, pass_count, pass_expires_at, created_by)
       values ($1, greatest(now(), ${PARIS_DAY_START("$2")}), ${PARIS_DAY_END("$3")}, $4,
         case when $5::date is null then null else ${PARIS_DAY_END("$5")} end, $6)
       returning id`,
      [campaign.name, campaign.startsOn, campaign.endsOn, campaign.passCount, campaign.passExpiresOn, campaign.createdBy],
    );
    return rows[0].id;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23P01") return "overlap";
    if (code === "23514") return "invalid";
    throw error;
  }
}

export async function findCampaigns(): Promise<CampaignRow[]> {
  const db = await getDb();
  const { rows } = await db.query<CampaignRow>(
    `select c.id, c.name, c.starts_at, c.ends_at, c.pass_count, c.pass_expires_at, c.created_at,
       count(distinct p.user_id)::int as accounts, count(p.id)::int as passes, count(p.id) filter (where p.is_activated)::int as activated
     from pass_campaign c left join trip_pass p on p.campaign_id = c.id
     group by c.id
     order by c.starts_at desc`,
  );
  return rows;
}

// Campagne en cours arrêtée maintenant : les pass déjà donnés restent à leurs comptes.
export async function endCampaignNow(id: number): Promise<string | null> {
  const db = await getDb();
  const { rows } = await db.query<{ name: string }>(
    "update pass_campaign set ends_at = now() where id = $1 and starts_at <= now() and ends_at > now() returning name",
    [id],
  );
  return rows[0]?.name ?? null;
}

// Seulement une campagne pas encore commencée (aucun pass donné).
export async function deleteFutureCampaign(id: number): Promise<string | null> {
  const db = await getDb();
  const { rows } = await db.query<{ name: string }>("delete from pass_campaign where id = $1 and starts_at > now() returning name", [id]);
  return rows[0]?.name ?? null;
}

// Nouveau compte : les pass de la campagne en cours (s'il y en a une) rangés dans « mes pass », en une requête.
export async function insertCampaignPasses(userId: string): Promise<{ campaignId: number; count: number } | null> {
  const db = await getDb();
  const { rows } = await db.query<{ campaign_id: number }>(
    `insert into trip_pass (user_id, campaign_id, expires_at)
     select $1, c.id, c.pass_expires_at
       from pass_campaign c, generate_series(1, c.pass_count)
      where c.starts_at <= now() and c.ends_at > now()
     returning campaign_id`,
    [userId],
  );
  return rows.length === 0 ? null : { campaignId: rows[0].campaign_id, count: rows.length };
}
