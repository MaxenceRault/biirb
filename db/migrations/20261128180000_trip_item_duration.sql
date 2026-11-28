set role brb_admin;

-- Durée estimée d'une activité (minutes, temps sur place sans le trajet vers la suivante) : fin = début + durée.
-- null : inconnue (activité créée avant), affichée avec son heure de début seule.
alter table trip_item add column duration_minutes smallint check (duration_minutes between 5 and 1440);
alter table trip_suggestion add column duration_minutes smallint check (duration_minutes between 5 and 1440);

reset role;
