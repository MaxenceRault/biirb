set role brb_admin;

-- Retour pour Biirbou (après le voyage) : réponses fixes de chaque voyageur (jamais de texte), modifiables pendant le
-- mois qui suit la fin. Le dernier retour préremplit les curseurs « Affinez vos envies » du voyage suivant.
create table trip_feedback (
  trip_id integer not null references trip (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and answers - array['pace', 'liked', 'change'] = '{}'::jsonb),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index trip_feedback_user_updated_idx on trip_feedback (user_id, updated_at desc);

grant select, insert, update on trip_feedback to brb_app;
