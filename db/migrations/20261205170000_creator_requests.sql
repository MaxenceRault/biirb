-- Statut créateur sur demande : à partir de 5 récits visibles, le contributeur le demande, un admin accepte ou refuse
-- (journal admin_action). Accordé, il est gardé même si le créateur repasse sous 5 récits ; un admin peut le retirer.
-- Remplace le statut calculé de 20261205150000_collections_creator.sql (aucun créateur n'existe encore).
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit cette table et cette colonne.

set role brb_admin;

-- null : pas créateur ; sinon date d'acceptation de la demande.
alter table users add column creator_since timestamptz;

create type creator_request_status as enum ('pending', 'approved', 'rejected');

create table creator_request (
  id integer generated always as identity primary key,
  user_id uuid not null references users (id) on delete cascade,
  status creator_request_status not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  -- Admin supprimé ensuite : la décision reste, sans auteur.
  decided_by uuid references users (id) on delete set null
);

-- Une seule demande en attente par compte.
create unique index creator_request_one_pending on creator_request (user_id) where status = 'pending';

grant select, insert, update on creator_request to brb_app;
grant update (creator_since) on users to brb_app;

reset role;
