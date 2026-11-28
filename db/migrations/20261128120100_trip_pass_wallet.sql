set role brb_admin;

-- Pass possédés par un compte (« mes pass ») : offerts par un admin (bêta) ou achetés à l'avance (plus tard : lot de
-- 3 pass au prix de 2), puis activés par le compte sur un voyage dont il est éditeur. Un achat fait depuis un voyage
-- reste activé tout de suite sur ce voyage, comme avant.
-- expires_at : date limite d'activation (pass offerts) ; null : jamais périmé (pass achetés). Un pass activé à temps
-- reste acquis au voyage.
alter table trip_pass add column expires_at timestamptz;
-- Activé = rattaché à un voyage (trip_id, assigned_at) : calculé par la base, jamais en contradiction.
alter table trip_pass add column is_activated boolean generated always as (trip_id is not null) stored;

-- « Mes pass » : les pass d'un compte pas encore activés.
create index trip_pass_wallet_idx on trip_pass (user_id) where trip_id is null;

reset role;
