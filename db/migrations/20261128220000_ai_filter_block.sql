set role brb_admin;

-- Messages bloqués par les filtres sans IA de Biirbou, comptés par jour et par motif (jamais le texte du message) :
-- repérer dans le tableau de bord de l'admin un motif qui bloque trop de questions innocentes.
create table ai_filter_block (
  day date not null,
  filter varchar(40) not null check (filter ~ '^[a-z0-9-]{1,40}$'),
  count integer not null default 0 check (count >= 0),
  primary key (day, filter)
);

grant select, insert, update on ai_filter_block to brb_app;

reset role;
