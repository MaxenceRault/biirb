set role brb_admin;

-- Préférences choisies au curseur avant la génération, en une colonne : {"budget": -1, "pace": 2, …}. Clés connues
-- seulement (budget, pace, effort, setting, focus, offbeat), entiers de -2 à +2 ; clé absente : peu importe. Jamais de
-- texte : le serveur les traduit en phrases fixes pour Biirbou (génération, réimagination, jour re-généré, discussion).
alter table trip
  add column preferences jsonb not null default '{}'
  check (
    jsonb_typeof(preferences) = 'object'
    and preferences - array['budget', 'pace', 'effort', 'setting', 'focus', 'offbeat'] = '{}'::jsonb
    and not jsonb_path_exists(preferences, '$.* ? (@.type() != "number" || @ < -2 || @ > 2 || @ != @.floor())')
  );

-- brb_app a déjà select, insert, update sur trip (20261015120000_create_trip.sql) : rien à accorder.

reset role;
