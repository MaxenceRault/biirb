-- Campagnes d'inscription : pendant [starts_at, ends_at), chaque nouveau compte reçoit pass_count pass voyage dans
-- « mes pass » (à activer avant pass_expires_at s'il est donné). Créées et terminées par un admin (journal admin_action).
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit ces tables.

set role brb_admin;

create table pass_campaign (
  id integer generated always as identity primary key,
  name varchar(80) not null check (char_length(btrim(name)) between 3 and 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  pass_count smallint not null check (pass_count between 1 and 10),
  -- Date limite d'activation des pass offerts ; null : jamais périmés. Jamais avant la fin de la campagne.
  pass_expires_at timestamptz,
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (pass_expires_at is null or pass_expires_at >= ends_at),
  -- Jamais deux campagnes en même temps : un compte n'en reçoit qu'une.
  constraint pass_campaign_no_overlap exclude using gist (tstzrange(starts_at, ends_at) with &&)
);

-- Pass offert par une campagne (null : acheté ou offert par un admin).
alter table trip_pass add column campaign_id integer references pass_campaign (id) on delete restrict;
create index trip_pass_campaign_idx on trip_pass (campaign_id) where campaign_id is not null;

-- Un pass sans paiement est un pass offert (admin ou campagne). L'ancienne règle exigeait granted_by : supprimer le
-- compte d'un ancien admin (granted_by on delete set null) échouait sur cette contrainte. La traçabilité reste dans
-- admin_action et campaign_id.
do $$
declare constraint_name text;
begin
  select conname into constraint_name from pg_constraint
   where conrelid = 'trip_pass'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%granted_by IS NOT NULL%';
  execute format('alter table trip_pass drop constraint %I', constraint_name);
end $$;
alter table trip_pass add constraint trip_pass_payment_check check (
  (bmc_payment_id is not null and amount is not null and currency is not null)
  or (bmc_payment_id is null and amount is null and currency is null)
);

grant select, insert, update (ends_at), delete on pass_campaign to brb_app;

reset role;
