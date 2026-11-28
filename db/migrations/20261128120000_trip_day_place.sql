set role brb_admin;

-- Ville de chaque jour du voyage (lieu GeoNames où dort le voyageur ce soir-là) : fixée à la génération (séjours de
-- Biirbou) ou à l'import d'un document. La carte et la « ville du jour » (heure locale, météo, trajets) s'appuient
-- dessus avant de deviner la ville dans le texte des activités (homonymes : un restaurant « Kyoto » à Paris…).
create table trip_day (
  trip_id integer not null references trip (id) on delete cascade,
  day date not null,
  place_id integer not null check (place_id > 0),
  primary key (trip_id, day)
);

grant select, insert, update, delete on trip_day to brb_app;

reset role;
