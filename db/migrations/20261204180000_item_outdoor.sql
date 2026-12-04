-- Activité en extérieur (alerte météo du planning) : donnée par Biirbou pour chaque activité qu'il écrit, corrigeable à
-- la main. Null : inconnu (activité plus ancienne, saisie à la main ou reprise d'un document) : jamais d'alerte.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui écrit ces colonnes.

set role brb_admin;

alter table trip_item add column outdoor boolean;

-- Proposition de la discussion : l'indication suit l'activité quand elle est acceptée.
alter table trip_suggestion add column outdoor boolean;

-- Droits inchangés : brb_app a déjà select / insert / update sur trip_item et trip_suggestion.

reset role;
