-- Usage des récits par Biirbou (#114) : un auteur peut refuser que ses récits publiés inspirent les voyages des autres
-- (envoyés à Biirbou à la génération) et soient repris en voyage (« Reprendre ce voyage »). Accepté par défaut (CGU).
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit cette colonne.

set role brb_admin;

alter table users add column ai_inspiration boolean not null default true;

grant update (ai_inspiration) on users to brb_app;
-- Refus : les extractions déjà gardées de ses récits sont supprimées.
grant delete on post_extraction to brb_app;

reset role;
