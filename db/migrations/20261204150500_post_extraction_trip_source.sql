-- Récit repris en voyage (#85, #86) : lieux et activités extraits d'un récit par Biirbou, gardés pour ne payer
-- l'extraction qu'une fois par langue (un récit n'est jamais modifié après publication : titres écrits dans la langue
-- de l'interface) ; voyage relié au récit d'origine.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit cette table et cette colonne.

set role brb_admin;

-- items : liste revalidée par le serveur (titre, catégorie, lieu, à vérifier, doublon) ; supprimée avec le récit.
create table post_extraction (
  post_id integer not null references post (id) on delete cascade,
  locale varchar(5) not null check (locale in ('fr', 'en')),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 30),
  created_at timestamptz not null default now(),
  primary key (post_id, locale)
);

-- Récit supprimé : le voyage reste, sans lien.
alter table trip add column source_post_id integer references post (id) on delete set null;
create index trip_source_post_id_idx on trip (source_post_id);

-- Droits de l'application : lire et ajouter une extraction (jamais la modifier) ; trip a déjà select / insert.
grant select, insert on post_extraction to brb_app;

reset role;
