set role brb_admin;

-- Carnet de voyage de chaque membre, après le voyage : seulement ses écarts au programme commun (activités pas
-- faites, ajouts), jamais une copie du planning. Pas de ligne : programme suivi tel quel.
create table trip_journal (
  trip_id integer not null references trip (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  -- { "skipped": [id d'activité…], "added": [{ "day", "time", "title", "category" }…] }, validé par le serveur.
  changes jsonb not null default '{"skipped": [], "added": []}'
    check (jsonb_typeof(changes) = 'object' and pg_column_size(changes) <= 32768),
  -- Carnet finalisé : figé, rouvrable pendant 3 jours.
  finalized_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

grant select, insert, update on trip_journal to brb_app;

reset role;
