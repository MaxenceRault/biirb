-- Parcours d'accueil (#91) : centres d'intérêt, destinations préférées et style de voyage, tous facultatifs et
-- modifiables ensuite. Une ligne = parcours vu (même passé sans rien choisir : il n'est plus proposé).
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit cette table.

set role brb_admin;

create table user_travel_profile (
  user_id uuid primary key references users (id) on delete cascade,
  -- Types de récit (archetype) : vérifiés actifs par le serveur à l'enregistrement, ceux désactivés depuis sont ignorés.
  archetype_ids integer[] not null default '{}' check (cardinality(archetype_ids) <= 20),
  -- Lieux GeoNames (src/server/places), vérifiés par le serveur.
  place_ids integer[] not null default '{}' check (cardinality(place_ids) <= 5),
  -- Mêmes curseurs que trip.preferences : valeurs par défaut de la création d'un voyage.
  style jsonb not null default '{}' check (
    jsonb_typeof(style) = 'object'
    and style - array['budget', 'pace', 'effort', 'setting', 'focus', 'offbeat'] = '{}'::jsonb
    and not jsonb_path_exists(style, '$.* ? (@.type() != "number" || @ < -2 || @ > 2 || @ != @.floor())')
  ),
  updated_at timestamptz not null default now()
);

-- Droits de l'application : lire et enregistrer le profil de voyage de l'utilisateur connecté.
grant select, insert, update on user_travel_profile to brb_app;

reset role;
