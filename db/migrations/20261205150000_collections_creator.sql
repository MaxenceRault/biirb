-- Collections de récits enregistrés et profil créateur.
-- 1. Collections nommées (privées) : un récit rangé dans une collection est aussi enregistré (post_save) ; retirer
--    l'enregistrement le retire de toutes les collections de l'utilisateur (côté serveur).
-- 2. Profil créateur (statut calculé : 5 récits visibles ou plus) : biographie et liens externes, publics.
-- 3. Vues des récits : compteurs anonymes par récit et par jour (jamais d'IP ni d'identifiant), lus par le créateur seul.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit ces tables et colonnes.

set role brb_admin;

create table post_collection (
  id integer generated always as identity primary key,
  user_id uuid not null references users (id) on delete cascade,
  name varchar(60) not null check (char_length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table post_collection_item (
  collection_id integer not null references post_collection (id) on delete cascade,
  post_id integer not null references post (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, post_id)
);

-- Liens : https seulement, 4 au plus (domaines vérifiés par le serveur : réseaux connus et un site personnel).
alter table users
  add column bio varchar(300) check (char_length(trim(bio)) between 1 and 300),
  add column links jsonb not null default '[]' check (
    jsonb_typeof(links) = 'array'
    and jsonb_array_length(links) <= 4
    and not jsonb_path_exists(links, '$[*] ? (@.type() != "string" || !(@ like_regex "^https://[^\\s]{1,200}$"))')
  );

create table post_view_daily (
  post_id integer not null references post (id) on delete cascade,
  day date not null,
  views integer not null default 0 check (views >= 0),
  primary key (post_id, day)
);

grant select, insert, delete on post_collection to brb_app;
grant select, insert, delete on post_collection_item to brb_app;
grant select, insert, update on post_view_daily to brb_app;
-- Droits de mise à jour de users accordés colonne par colonne (init) : les deux nouvelles seulement.
grant update (bio, links) on users to brb_app;

reset role;
