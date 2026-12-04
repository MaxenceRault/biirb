-- Suppression d'un compte (#112) : achats gardés anonymisés, trace durable de la demande.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui écrit dans ces colonnes et cette table.

set role brb_admin;

-- Pass retiré sans action d'un admin : voyage supprimé, ou pass non activé d'un compte supprimé.
alter table trip_pass add column void_reason varchar(20) check (void_reason in ('trip_deleted', 'account_deleted'));

-- Un voyage supprimé ne supprime plus la trace de vente de son pass (obligations comptables) : le pass est retiré
-- (jamais rendu à « mes pass »), puis détaché du voyage.
alter table trip_pass drop constraint trip_pass_trip_id_fkey;
alter table trip_pass add constraint trip_pass_trip_id_fkey foreign key (trip_id) references trip (id) on delete set null;
alter table trip_pass drop constraint trip_pass_check1;
alter table trip_pass add constraint trip_pass_assigned_check
  check ((trip_id is null) = (assigned_at is null) or (trip_id is null and revoked_at is not null));

-- granted_by passe à null quand l'admin qui a offert le pass supprime son compte : la contrainte ne l'exige plus.
-- « if exists » : la même contrainte a déjà pu être posée par la migration des campagnes de pass (pass_campaign).
alter table trip_pass drop constraint if exists trip_pass_check;
alter table trip_pass drop constraint if exists trip_pass_payment_check;
alter table trip_pass add constraint trip_pass_payment_check check (
  (bmc_payment_id is not null and amount is not null and currency is not null)
  or (bmc_payment_id is null and amount is null and currency is null)
);

create function trip_pass_void_on_trip_delete() returns trigger language plpgsql as $$
begin
  update trip_pass set revoked_at = coalesce(revoked_at, now()), void_reason = coalesce(void_reason, 'trip_deleted')
   where trip_id = old.id;
  return old;
end;
$$;

create trigger trip_pass_void_on_trip_delete before delete on trip
  for each row execute function trip_pass_void_on_trip_delete();

-- Trace de chaque suppression de compte : jamais d'email ni de nom, l'identifiant ne désigne plus personne.
create table account_deletion (
  id integer generated always as identity primary key,
  user_id uuid not null,
  requested_by varchar(10) not null check (requested_by in ('self', 'admin')),
  admin_id uuid references users (id) on delete set null,
  transferred_trips integer not null check (transferred_trips >= 0),
  deleted_trips integer not null check (deleted_trips >= 0),
  forfeited_passes integer not null check (forfeited_passes >= 0),
  created_at timestamptz not null default now()
);

-- Droits de l'application : anonymiser les achats du compte supprimé, inscrire la trace (jamais la modifier).
grant update (user_id, payer_email_hash, payer_email_hint, void_reason) on trip_pass to brb_app;
grant insert on account_deletion to brb_app;

reset role;
