set role brb_admin;

-- Notes écrites par les voyageurs (jamais par Biirbou, jamais envoyées à Biirbou) : bloc-notes du voyage et note de
-- chaque activité (lien, heure de rendez-vous, code de réservation…). Partagées avec les membres, modifiées par les éditeurs.
alter table trip add column notes varchar(5000);
alter table trip_item add column note varchar(1000);

reset role;
