import "server-only";
import { getDb } from "@/server/infra/db";

const ACTIVE = "refunded_at is null and revoked_at is null";
// Pass d'un compte encore utilisables : pas activés, ni remboursés, ni retirés, ni périmés (date limite d'activation).
const USABLE = `${ACTIVE} and trip_id is null and user_id is not null and (expires_at is null or expires_at > now())`;

export type TripPassPurchase = {
  bmcPaymentId: number;
  // null : aucun compte Biirb avec l'email du paiement.
  userId: string | null;
  currency: string;
  // null : email absent du paiement.
  payerEmailHash: string | null;
  payerEmailHint: string | null;
  // Un pass par élément, montant payé déjà réparti. pack : pass d'un lot (rangé dans « mes pass »), sinon pass seul
  // (activé sur le voyage de la commande s'il y en a une).
  units: { amount: number; pack: boolean }[];
};

type OrderConsents = { sales_terms_version: string; withdrawal_waived_at: string };

export async function hasActiveTripPass(tripId: number): Promise<boolean> {
  const db = await getDb();
  const { rows } = await db.query(`select 1 from trip_pass where trip_id = $1 and ${ACTIVE} limit 1`, [tripId]);
  return rows.length > 0;
}

// Une commande par compte : choisir un autre voyage remplace la précédente. Consentements datés de maintenant.
export async function saveTripPassOrder(userId: string, tripId: number, salesTermsVersion: string) {
  const db = await getDb();
  await db.query(
    `insert into trip_pass_order (user_id, trip_id, sales_terms_version, withdrawal_waived_at) values ($1, $2, $3, now())
     on conflict (user_id) do update
       set trip_id = excluded.trip_id, sales_terms_version = excluded.sales_terms_version,
         withdrawal_waived_at = excluded.withdrawal_waived_at, created_at = now()`,
    [userId, tripId, salesTermsVersion],
  );
}

// Pass seul rattaché au voyage de la commande (moins de 24 h) du payeur ; pass d'un lot, ou sans commande : rangés dans
// « mes pass » du payeur ; sans compte : gardés « à rattacher » (trip_id et user_id null). null : achat déjà enregistré.
export async function recordTripPassPurchase(purchase: TripPassPurchase): Promise<{ tripId: number | null } | null> {
  const db = await getDb();
  const client = await db.connect();
  try {
    await client.query("begin");
    const hasSingle = purchase.units.some((unit) => !unit.pack);
    const hasPack = purchase.units.some((unit) => unit.pack);
    const { rows: orders } =
      purchase.userId && hasSingle
        ? await client.query<OrderConsents & { trip_id: number }>(
            `delete from trip_pass_order
             where user_id = $1 and created_at > now() - interval '24 hours'
             returning trip_id, sales_terms_version, withdrawal_waived_at`,
            [purchase.userId],
          )
        : { rows: [] };
    // Commande depuis « Mes pass voyage » : lot, ou pass seul sans voyage commandé.
    const { rows: walletOrders } =
      purchase.userId && (hasPack || (hasSingle && orders.length === 0))
        ? await client.query<OrderConsents>(
            `delete from trip_pass_pack_order
             where user_id = $1 and created_at > now() - interval '24 hours'
             returning sales_terms_version, withdrawal_waived_at`,
            [purchase.userId],
          )
        : { rows: [] };
    const tripId = orders[0]?.trip_id ?? null;

    for (const [index, unit] of purchase.units.entries()) {
      const unitTripId = unit.pack ? null : tripId;
      // Consentements de la commande gardés avec chaque pass (preuve).
      const consents = unit.pack ? walletOrders[0] : (orders[0] ?? walletOrders[0]);
      const inserted = await client.query(
        `insert into trip_pass (trip_id, user_id, bmc_payment_id, pack_unit, amount, currency, payer_email_hash, payer_email_hint,
           sales_terms_version, withdrawal_waived_at, assigned_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, case when $1::int is null then null else now() end)
         on conflict (bmc_payment_id, pack_unit) do nothing`,
        [
          unitTripId,
          purchase.userId,
          purchase.bmcPaymentId,
          index + 1,
          unit.amount,
          purchase.currency,
          purchase.payerEmailHash,
          purchase.payerEmailHint,
          consents?.sales_terms_version ?? null,
          consents?.withdrawal_waived_at ?? null,
        ],
      );
      // Déjà reçu : les commandes ne sont pas consommées une seconde fois.
      if (inserted.rowCount === 0) {
        await client.query("rollback");
        return null;
      }
    }
    await client.query("commit");
    return { tripId };
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// Tous les pass du paiement (un lot entier), activés ou non. false : achat inconnu ou déjà remboursé.
export async function refundTripPass(bmcPaymentId: number): Promise<boolean> {
  const db = await getDb();
  // Journal admin (#110) dans la même requête : écrit seulement si des pass viennent d'être retirés (jamais deux fois).
  const { rows } = await db.query<{ refunded: number }>(
    `with refunded as (
       update trip_pass set refunded_at = now() where bmc_payment_id = $1 and refunded_at is null
       returning trip_id
     ), logged as (
       insert into admin_action (admin_id, action, target_type, target_id, details)
       select null, 'trip_pass.refund', 'payment', $1::text,
              jsonb_build_object('passes', count(*), 'activated', count(trip_id))
       from refunded having count(*) > 0
     )
     select count(*)::int as refunded from refunded`,
    [bmcPaymentId],
  );
  return rows[0].refunded > 0;
}

// Commande depuis « Mes pass voyage » (table trip_pass_pack_order : lot ou pass seul), une par compte, remplacée à chaque
// demande. Consentements datés de maintenant. Une commande de voyage en cours est annulée : le pass seul va dans « mes pass ».
export async function saveWalletPassOrder(userId: string, salesTermsVersion: string) {
  const db = await getDb();
  await db.query("delete from trip_pass_order where user_id = $1", [userId]);
  await db.query(
    `insert into trip_pass_pack_order (user_id, sales_terms_version, withdrawal_waived_at) values ($1, $2, now())
     on conflict (user_id) do update
       set sales_terms_version = excluded.sales_terms_version, withdrawal_waived_at = excluded.withdrawal_waived_at, created_at = now()`,
    [userId, salesTermsVersion],
  );
}

export type UnassignedTripPassRow = {
  id: number;
  amount: string;
  currency: string;
  payer_email_hint: string | null;
  created_at: string;
  // Compte Brb de même email, s'il existe.
  payer: { username: string } | null;
};

export async function findUnassignedTripPasses(): Promise<UnassignedTripPassRow[]> {
  const db = await getDb();
  const { rows } = await db.query<UnassignedTripPassRow>(
    `select p.id, p.amount, p.currency, p.payer_email_hint, p.created_at,
       case when u.id is null then null else json_build_object('username', u.username) end as payer
     from trip_pass p left join users u on u.id = p.user_id
     -- Achats seulement : un pass offert dont le compte a été supprimé n'est à personne, pas « à rattacher ».
     where p.trip_id is null and p.user_id is null and p.bmc_payment_id is not null and p.refunded_at is null and p.revoked_at is null
     order by p.created_at`,
  );
  return rows;
}

export type TripPassRow = {
  id: number;
  // id : identifiant public (UUID) du voyage.
  trip: { id: string; title: string; owner: string };
  gift: boolean;
  assigned_at: string;
};

export async function findActiveTripPasses(limit: number): Promise<TripPassRow[]> {
  const db = await getDb();
  const { rows } = await db.query<TripPassRow>(
    `select p.id, json_build_object('id', t.public_id, 'title', t.title, 'owner', o.username) as trip,
       p.bmc_payment_id is null as gift, p.assigned_at
     from trip_pass p join trip t on t.id = p.trip_id join users o on o.id = t.user_id
     where p.refunded_at is null and p.revoked_at is null
     order by p.assigned_at desc
     limit $1`,
    [limit],
  );
  return rows;
}

// Empreinte de l'email du paiement : comparée à l'adresse déclarée par l'acheteur avant de rattacher.
export async function findUnassignedTripPassEmailHash(id: number): Promise<{ payer_email_hash: string | null } | null> {
  const db = await getDb();
  const { rows } = await db.query<{ payer_email_hash: string | null }>(
    `select payer_email_hash from trip_pass where id = $1 and trip_id is null and ${ACTIVE}`,
    [id],
  );
  return rows[0] ?? null;
}

// false : achat introuvable, déjà rattaché, remboursé ou retiré.
export async function assignTripPass(id: number, tripId: number, adminId: string): Promise<boolean> {
  const db = await getDb();
  const { rowCount } = await db.query(
    `update trip_pass set trip_id = $2, granted_by = $3, assigned_at = now()
     where id = $1 and trip_id is null and ${ACTIVE}`,
    [id, tripId, adminId],
  );
  return rowCount === 1;
}

export async function insertGiftTripPass(tripId: number, adminId: string): Promise<number> {
  const db = await getDb();
  const { rows } = await db.query<{ id: number }>(
    "insert into trip_pass (trip_id, granted_by, assigned_at) values ($1, $2, now()) returning id",
    [tripId, adminId],
  );
  return rows[0].id;
}

// null : pass introuvable ou déjà inactif. trip_public_id : pour le journal (null : achat jamais rattaché).
export async function revokeTripPass(id: number): Promise<{ trip_public_id: string | null } | null> {
  const db = await getDb();
  const { rows } = await db.query<{ trip_public_id: string | null }>(
    `update trip_pass p set revoked_at = now() where p.id = $1 and p.refunded_at is null and p.revoked_at is null
     returning (select t.public_id from trip t where t.id = p.trip_id) as trip_public_id`,
    [id],
  );
  return rows[0] ?? null;
}

// Pass utilisables d'un compte (« mes pass »), le plus proche de sa date limite d'abord.
export async function findWalletPasses(userId: string): Promise<{ expires_at: string | null }[]> {
  const db = await getDb();
  const { rows } = await db.query<{ expires_at: string | null }>(
    `select expires_at from trip_pass where user_id = $1 and ${USABLE} order by expires_at nulls last, created_at`,
    [userId],
  );
  return rows;
}

// Active sur le voyage le pass du compte le plus proche de sa date limite (voyage verrouillé : jamais deux pass actifs).
export async function activateWalletPass(userId: string, tripId: number): Promise<"activated" | "already_active" | "no_pass"> {
  const client = await (await getDb()).connect();
  try {
    await client.query("begin");
    await client.query("select 1 from trip where id = $1 for update", [tripId]);
    const { rows: active } = await client.query(`select 1 from trip_pass where trip_id = $1 and ${ACTIVE} limit 1`, [tripId]);
    if (active.length > 0) {
      await client.query("rollback");
      return "already_active";
    }
    const { rowCount } = await client.query(
      `update trip_pass set trip_id = $2, assigned_at = now()
       where id = (select id from trip_pass where user_id = $1 and ${USABLE}
                   order by expires_at nulls last, created_at limit 1 for update)`,
      [userId, tripId],
    );
    await client.query(rowCount === 1 ? "commit" : "rollback");
    return rowCount === 1 ? "activated" : "no_pass";
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// Pass offerts par un admin à un compte (bêta) : date limite d'activation à la fin de expiresOn (heure de Paris), ou aucune.
export async function insertWalletGiftPasses(userId: string, adminId: string, count: number, expiresOn: string | null): Promise<number[]> {
  const db = await getDb();
  const { rows } = await db.query<{ id: number }>(
    `insert into trip_pass (user_id, granted_by, expires_at)
     select $1, $2, case when $4::date is null then null else ($4::date + 1)::timestamp at time zone 'Europe/Paris' end
     from generate_series(1, $3)
     returning id`,
    [userId, adminId, count, expiresOn],
  );
  return rows.map((row) => row.id);
}

export type WalletTripPassRow = { id: number; owner: string; gift: boolean; expires_at: string | null; created_at: string };

// Admin : pass possédés par des comptes et pas encore activés (périmés compris, pour les retirer).
export async function findWalletTripPasses(limit: number): Promise<WalletTripPassRow[]> {
  const db = await getDb();
  const { rows } = await db.query<WalletTripPassRow>(
    `select p.id, u.username as owner, p.bmc_payment_id is null as gift, p.expires_at, p.created_at
     from trip_pass p join users u on u.id = p.user_id
     where p.trip_id is null and ${ACTIVE.replace(/(refunded_at|revoked_at)/g, "p.$1")}
     order by p.created_at desc
     limit $1`,
    [limit],
  );
  return rows;
}
