-- Invitation à un voyage par pseudo : l'invité est prévenu dans le centre de notifications (avant, seulement dans
-- « Mes voyages »). Visible tant que l'invitation est en attente, puis comme les autres une fois membre.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui écrit ce type de notification.

set role brb_admin;

alter type notification_kind add value 'trip_invitation';

-- Droits inchangés : brb_app a déjà insert / select sur notification et select sur trip_invitation.

reset role;
