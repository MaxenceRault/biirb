set role brb_admin;

-- Logement d'une nuit du voyage (bloc « Logement » en bas de chaque journée du planning) : où dort le voyageur ce
-- soir-là, pour retrouver sa réservation sans chercher dans d'autres apps. Titre (ville ou nom du logement), adresse et
-- lien de la réservation facultatifs. Lien en https uniquement (jamais javascript: ni http:). Saisi par les éditeurs.
create table trip_lodging (
  trip_id integer not null references trip (id) on delete cascade,
  day date not null,
  title varchar(100) not null check (char_length(trim(title)) between 1 and 100),
  address varchar(300) check (char_length(trim(address)) between 1 and 300),
  url varchar(500) check (url ~ '^https://[^\s<>"]+$'),
  updated_at timestamptz not null default now(),
  primary key (trip_id, day)
);

grant select, insert, update, delete on trip_lodging to brb_app;

reset role;
