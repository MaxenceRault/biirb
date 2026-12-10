-- Voyage de groupe : le vote décide (remplace le vote consultatif). Dans un voyage à plusieurs, chaque proposition
-- (de Biirbou, ou d'un membre qui ajoute, modifie ou retire une activité à la main) s'applique seulement si le groupe
-- vote pour ; un éditeur ne passe plus outre. Décision à la majorité des membres, égalité tranchée par le propriétaire.
-- À exécuter dans Cloud SQL Studio (Console GCP → SQL → biirb-db1), connecté avec son compte Google.
-- ⚠️ À exécuter AVANT de déployer le code qui lit ces colonnes.

set role brb_admin;

-- Proposition d'un membre : pas de réponse de Biirbou derrière (message_id null), son auteur à la place.
alter table trip_suggestion alter column message_id drop not null;
alter table trip_suggestion
  add column proposer_id uuid references users (id) on delete cascade,
  -- Fin du vote (null : pas mise au vote, voyage à un seul membre) ; decided_at : décidée par le vote (null : en attente,
  -- réponse d'un voyageur seul, ou plus applicable au moment de la décision).
  add column vote_deadline timestamptz,
  add column decided_at timestamptz,
  add constraint trip_suggestion_author_check check (message_id is not null or proposer_id is not null);

-- Votes ouverts d'un voyage, relus à chaque lecture du voyage (fin du vote atteinte : décision).
create index trip_suggestion_open_vote_idx on trip_suggestion (trip_id, vote_deadline) where status = 'pending' and vote_deadline is not null;

alter type notification_kind add value 'vote_opened';
alter type notification_kind add value 'vote_passed';
alter type notification_kind add value 'vote_rejected';

-- Droits inchangés : brb_app a déjà select / insert / update sur trip_suggestion et insert sur notification.

reset role;
