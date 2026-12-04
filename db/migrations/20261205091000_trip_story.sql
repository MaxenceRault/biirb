set role brb_admin;

-- « Raconter mon voyage » (après le voyage) : moments forts choisis par chaque voyageur (activité de ce voyage, note de
-- 1 à 5, avis d'une ligne), ce qu'il veut mettre en avant et la mise en page choisie. Base du récit prérempli, et plus
-- tard des avis sur les activités. Modifiable pendant le mois qui suit la fin.
create table trip_story (
  trip_id integer not null references trip (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  highlights jsonb not null default '[]' check (jsonb_typeof(highlights) = 'array' and jsonb_array_length(highlights) <= 5),
  message varchar(500),
  layout varchar(20) not null default 'dayByDay' check (layout in ('dayByDay', 'highlights', 'practical')),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

grant select, insert, update on trip_story to brb_app;
