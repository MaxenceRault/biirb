-- Parcours d'accueil (#91) : fait ou passé. Tant qu'il ne l'est pas, il est proposé après la connexion et l'inscription ;
-- il reste rejouable depuis le profil (« Refaire le tutoriel ») sans changer cet état.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit cette colonne.

set role brb_admin;

alter table users add column onboarding_done boolean not null default false;

-- Comptes qui ont déjà rempli leurs envies de voyage : parcours fait.
update users set onboarding_done = true where id in (select user_id from user_travel_profile);

grant update (onboarding_done) on users to brb_app;

reset role;
