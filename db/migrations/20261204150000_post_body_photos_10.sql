-- Récits : jusqu'à 10 photos dans le texte (au lieu de 5), réduites par le navigateur avant l'envoi.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui accepte 10 photos.

set role brb_admin;

alter table post drop constraint post_body_photo_urls_check;
alter table post add constraint post_body_photo_urls_check check (cardinality(body_photo_urls) <= 10);

reset role;
