set role brb_admin;

-- Langue de l'interface choisie par l'utilisateur (sélecteur de la Navbar, ou langue de la page à l'inscription).
-- Sert à ce que le serveur envoie sans page ouverte : emails, notifications, exports, réponses de Biirbou.
alter table users add column locale varchar(2) not null default 'fr' constraint users_locale_check check (locale in ('fr', 'en'));

grant update (locale) on users to brb_app;
