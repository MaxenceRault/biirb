set role brb_admin;

-- Lieux : passage de country-state-city (code pays + code région + nom anglais de la ville) aux identifiants GeoNames
-- (src/server/places/places.json, numéro du lieu le plus précis : ville, région, île ou pays). Phase 1 : nouvelles
-- colonnes remplies d'après la correspondance ci-dessous, les anciennes restent (le code en ligne les lit encore).
-- Phase 2, après le déploiement : colonnes place_id obligatoires, anciennes colonnes state_code / city supprimées.
--
-- Correspondance calculée et vérifiée hors ligne (nom, région, distance) ; une ville de moins de 5 000 habitants absente
-- de GeoNames est rattachée à sa région, jamais à une autre ville :
--   BR GO Israelândia → Goiás, Brésil (#3462372)
--   CA · · → Canada (#6251999)
--   CA AB Banff → Banff, Alberta, Canada (#5892532)
--   CH · · → Suisse (#2658434)
--   CH GE Genève → Genève, Canton de Genève, Suisse (#2660646)
--   CN · · → Chine (#1814991)
--   CN BJ Beijing → Pékin, Municipalité de Pékin, Chine (#1816670)
--   CN SH Shanghai → Shanghai, Municipalité de Shanghai, Chine (#1796236)
--   DZ 25 Constantine → Constantine, Algérie (#2501152)
--   DZ 35 Boumerdas → Boumerdas, Boumerdes, Algérie (#2474141)
--   FR · · → France (#3017382)
--   FR CVL Tours → Tours, Centre-Val de Loire, France (#2972191)
--   FR HDF Calais → Calais, Hauts-de-France, France (#3029162)
--   FR IDF Ivry-sur-Seine → Ivry-sur-Seine, Région Île-de-France, France (#3012621)
--   FR IDF Montesson → Montesson, Région Île-de-France, France (#2992650)
--   FR IDF Paris → Paris, Région Île-de-France, France (#2988507)
--   FR PAC Graveson → Région Provence-Alpes-Côte d'Azur, France (#2985244)
--   FR PDL Le Mans → Le Mans, Région Pays de la Loire, France (#3003603)
--   FR PDL Le Pouliguen → Le Pouliguen, Région Pays de la Loire, France (#3002534)
--   FR PDL Saint-Nazaire → Saint-Nazaire, Région Pays de la Loire, France (#2977921)
--   FR PDL Sillé-le-Guillaume → Région Pays de la Loire, France (#2988289)
--   GB ENG London → Londres, Angleterre, Royaume-Uni (#2643743)
--   GB ENG Manchester → Manchester, Angleterre, Royaume-Uni (#2643123)
--   GR · · → Grèce (#390903)
--   GR H Delphi → Grèce-Centrale, Grèce (#6697800)
--   GR I Athens → Athènes, Attique, Grèce (#264371)
--   GR J Náfplio → Nauplie, Péloponnèse, Grèce (#256637)
--   GR L · → Égée-Méridionale, Grèce (#6697808)
--   GR L Oía → Égée-Méridionale, Grèce (#6697808)
--   ID · · → Indonésie (#1643084)
--   ID BA Bedugul → Bedugul, Bali, Indonésie (#7087175)
--   IE L Dublin → Dublin, Leinster, Irlande (#2964574)
--   JP · · → Japon (#1861060)
--   JP 13 Tokyo → Tokyo, Préfecture de Tokyo, Japon (#1850147)
--   JP 26 Kyoto → Kyōto, Préfecture de Kyoto, Japon (#1857910)
--   JP 27 Osaka → Osaka, préfecture d'Osaka, Japon (#1853909)
--   JP 47 Naha → Naha, Okinawa, Japon (#1856035)
--   JP 47 Okinawa → Okinawa, Japon (#1894616)
--   KH · · → Cambodge (#1831722)
--   KH 12 Phnom Penh → Phnom Penh, Municipalité de Phnom-Penh, Cambodge (#1821306)
--   KR 11 Seoul → Séoul, Corée du Sud (#1835848)
--   MA · · → Maroc (#2542007)
--   MA 08 Zagora → Zagora, Drâa-Tafilalet, Maroc (#2526452)
--   PA 6 París → Herrera, Panama (#3708710)
--   PE · · → Pérou (#3932488)
--   PE CUS Cusco → Cuzco, Pérou (#3941584)
--   PT · · → Portugal (#2264397)
--   PT 11 Lisbon → Lisbonne, District de Lisbonne, Portugal (#2267057)
--   US ID Paris → Paris, Idaho, États-Unis (#5603240)
--   VN · · → Viêt Nam (#1562822)
--   VN HN Hanoi → Hanoï, Viêt Nam (#1581129)
--   VN SG Ho Chi Minh City → Hô Chi Minh Ville, Ho Chi Minh City (HCMC), Viêt Nam (#1566083)

alter table post add column destination_place_id integer;
alter table trip add column destination_place_id integer;
alter table trip_destination add column place_id integer;
alter table tag add column place_id integer;

create temporary table place_map (country_code char(2), state_code varchar(10), city varchar(100), place_id integer not null);
insert into place_map (country_code, state_code, city, place_id) values
  ('BR', 'GO', 'Israelândia', 3462372),
  ('CA', null, null, 6251999),
  ('CA', 'AB', 'Banff', 5892532),
  ('CH', null, null, 2658434),
  ('CH', 'GE', 'Genève', 2660646),
  ('CN', null, null, 1814991),
  ('CN', 'BJ', 'Beijing', 1816670),
  ('CN', 'SH', 'Shanghai', 1796236),
  ('DZ', '25', 'Constantine', 2501152),
  ('DZ', '35', 'Boumerdas', 2474141),
  ('FR', null, null, 3017382),
  ('FR', 'CVL', 'Tours', 2972191),
  ('FR', 'HDF', 'Calais', 3029162),
  ('FR', 'IDF', 'Ivry-sur-Seine', 3012621),
  ('FR', 'IDF', 'Montesson', 2992650),
  ('FR', 'IDF', 'Paris', 2988507),
  ('FR', 'PAC', 'Graveson', 2985244),
  ('FR', 'PDL', 'Le Mans', 3003603),
  ('FR', 'PDL', 'Le Pouliguen', 3002534),
  ('FR', 'PDL', 'Saint-Nazaire', 2977921),
  ('FR', 'PDL', 'Sillé-le-Guillaume', 2988289),
  ('GB', 'ENG', 'London', 2643743),
  ('GB', 'ENG', 'Manchester', 2643123),
  ('GR', null, null, 390903),
  ('GR', 'H', 'Delphi', 6697800),
  ('GR', 'I', 'Athens', 264371),
  ('GR', 'J', 'Náfplio', 256637),
  ('GR', 'L', null, 6697808),
  ('GR', 'L', 'Oía', 6697808),
  ('ID', null, null, 1643084),
  ('ID', 'BA', 'Bedugul', 7087175),
  ('IE', 'L', 'Dublin', 2964574),
  ('JP', null, null, 1861060),
  ('JP', '13', 'Tokyo', 1850147),
  ('JP', '26', 'Kyoto', 1857910),
  ('JP', '27', 'Osaka', 1853909),
  ('JP', '47', 'Naha', 1856035),
  ('JP', '47', 'Okinawa', 1894616),
  ('KH', null, null, 1831722),
  ('KH', '12', 'Phnom Penh', 1821306),
  ('KR', '11', 'Seoul', 1835848),
  ('MA', null, null, 2542007),
  ('MA', '08', 'Zagora', 2526452),
  ('PA', '6', 'París', 3708710),
  ('PE', null, null, 3932488),
  ('PE', 'CUS', 'Cusco', 3941584),
  ('PT', null, null, 2264397),
  ('PT', '11', 'Lisbon', 2267057),
  ('US', 'ID', 'Paris', 5603240),
  ('VN', null, null, 1562822),
  ('VN', 'HN', 'Hanoi', 1581129),
  ('VN', 'SG', 'Ho Chi Minh City', 1566083);

update post p set destination_place_id = m.place_id from place_map m
 where m.country_code = p.destination_country_code and m.state_code is not distinct from p.destination_state_code and m.city is not distinct from p.destination_city;
update trip t set destination_place_id = m.place_id from place_map m
 where m.country_code = t.destination_country_code and m.state_code is not distinct from t.destination_state_code and m.city is not distinct from t.destination_city;
update trip_destination d set place_id = m.place_id from place_map m
 where m.country_code = d.country_code and m.state_code is not distinct from d.state_code and m.city is not distinct from d.city;
update tag g set place_id = m.place_id from place_map m
 where m.country_code = g.country_code and m.state_code is not distinct from g.state_code and m.city is not distinct from g.city;

-- Deux anciens lieux devenus le même lieu GeoNames (Oía et sa région) : un seul tag gardé, ses récits rattachés.
create temporary table tag_merge as
  select g.id, k.keep_id from tag g
    join (select place_id, min(id) as keep_id from tag where place_id is not null group by place_id having count(*) > 1) k using (place_id)
   where g.id <> k.keep_id;
insert into post_tag (post_id, tag_id) select pt.post_id, t.keep_id from post_tag pt join tag_merge t on t.id = pt.tag_id on conflict do nothing;
delete from tag where id in (select id from tag_merge);

drop table tag_merge;
drop table place_map;

-- Un tag par lieu. Droits : écrire le lieu d'un nouveau tag (insert ... on conflict do update).
create unique index tag_place_id_key on tag (place_id);
grant update (place_id) on tag to brb_app;

reset role;
