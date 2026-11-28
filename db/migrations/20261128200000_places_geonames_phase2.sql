set role brb_admin;

-- Lieux, phase 2 (après le déploiement du code GeoNames) : le lieu est obligatoire, les anciennes colonnes
-- (code de région et nom de ville de l'ancien système) sont supprimées, avec leurs contraintes et l'ancien index
-- unique des tags. Une ligne sans lieu fait échouer la migration : rien n'est modifié, à rattraper d'abord.
alter table post alter column destination_place_id set not null;
alter table tag alter column place_id set not null;
alter table trip alter column destination_place_id set not null;
alter table trip_destination alter column place_id set not null;

alter table post drop column destination_state_code, drop column destination_city;
alter table tag drop column state_code, drop column city;
alter table trip drop column destination_state_code, drop column destination_city;
alter table trip_destination drop column state_code, drop column city;

reset role;
