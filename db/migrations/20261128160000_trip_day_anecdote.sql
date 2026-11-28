set role brb_admin;

-- Anecdote du jour (« Le saviez-vous ? » du PDF), écrite par Biirbou avec le planning ; sur la ville du jour ou une
-- activité. Périmée si son activité est retirée ou renommée, ou si la ville du jour change : réécrite à l'export.
create table trip_day_anecdote (
  trip_id integer not null references trip (id) on delete cascade,
  day date not null,
  text varchar(300) not null check (char_length(text) between 1 and 300),
  -- Activité dont elle parle (null avec item_title : activité retirée depuis, donc périmée).
  item_id integer references trip_item (id) on delete set null,
  item_title varchar(120),
  -- Ville du jour quand elle a été écrite (null : voyage sans ville du jour enregistrée).
  place_id integer check (place_id > 0),
  created_at timestamptz not null default now(),
  primary key (trip_id, day)
);

grant select, insert, update, delete on trip_day_anecdote to brb_app;

reset role;
