-- Lot de pass voyage (article « Extra » Buy Me a Coffee à part) : un paiement crée plusieurs pass, rangés dans « mes pass »
-- du compte de même email, puis activés un par un sur des voyages. Acheté depuis le profil, après les CGV.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui écrit ces colonnes et cette table.

set role brb_admin;

-- Rang du pass dans le paiement (1 pour un pass seul, 1 à 3 pour un lot) : l'unicité passe du paiement au couple
-- (paiement, rang), le webhook reste idempotent.
alter table trip_pass add column pack_unit smallint not null default 1 check (pack_unit between 1 and 10);
alter table trip_pass drop constraint trip_pass_bmc_payment_id_key;
alter table trip_pass add constraint trip_pass_payment_unit_key unique (bmc_payment_id, pack_unit);

-- Commande d'un lot en cours : consentements donnés avant le lien de paiement, copiés sur les pass à l'achat.
-- Une seule par compte, valable 24 h (comme trip_pass_order, mais sans voyage : les pass vont dans « mes pass »).
create table trip_pass_pack_order (
  user_id uuid primary key references users (id) on delete cascade,
  sales_terms_version varchar(20) not null,
  withdrawal_waived_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- brb_app : insert et select déjà accordés sur trip_pass pour toute la table (nouvelle colonne comprise).
grant select, insert, update, delete on trip_pass_pack_order to brb_app;

reset role;
