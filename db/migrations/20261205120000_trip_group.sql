-- Voyage de groupe (#44 à #47) : préférences de chaque membre (mêmes curseurs que trip.preferences, jamais de texte
-- libre ni de donnée de santé) et votes consultatifs sur les propositions de Biirbou (un éditeur décide toujours).
-- Lues seulement pour les membres actuels du voyage : un membre retiré n'est plus compté.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit ces tables.

set role brb_admin;

create table trip_member_preference (
  trip_id integer not null references trip (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  preferences jsonb not null default '{}' check (
    jsonb_typeof(preferences) = 'object'
    and preferences - array['budget', 'pace', 'effort', 'setting', 'focus', 'offbeat'] = '{}'::jsonb
    and not jsonb_path_exists(preferences, '$.* ? (@.type() != "number" || @ < -2 || @ > 2 || @ != @.floor())')
  ),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

-- true : pour, false : contre. Une voix par membre et par proposition, modifiable ou retirée.
create table trip_suggestion_vote (
  suggestion_id integer not null references trip_suggestion (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  vote boolean not null,
  created_at timestamptz not null default now(),
  primary key (suggestion_id, user_id)
);

grant select, insert, update on trip_member_preference to brb_app;
grant select, insert, update, delete on trip_suggestion_vote to brb_app;

reset role;
