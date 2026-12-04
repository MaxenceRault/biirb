set role brb_admin;

-- Termes anglais de la modération du texte (interface en anglais). Mots ambigus écartés pour éviter les faux positifs
-- (« chink in the armour », « fag » = cigarette au Royaume-Uni, jurons d'exclamation autorisés comme en français).
insert into banned_word (term, reason, kind) values
  ('bastard', 'insult', 'word'), ('bastards', 'insult', 'word'),
  ('wanker', 'insult', 'word'), ('wankers', 'insult', 'word'),
  ('twat', 'insult', 'word'), ('twats', 'insult', 'word'),
  ('dickhead', 'insult', 'word'), ('dickheads', 'insult', 'word'),
  ('cocksucker', 'insult', 'word'), ('cocksuckers', 'insult', 'word'),
  ('motherfuckers', 'insult', 'word'), ('fucker', 'insult', 'word'), ('fuckers', 'insult', 'word'),
  ('cunts', 'insult', 'word'), ('whores', 'insult', 'word'), ('sluts', 'insult', 'word'),
  ('son of a bitch', 'insult', 'phrase'),
  ('faggot', 'hate', 'word'), ('faggots', 'hate', 'word'),
  ('spic', 'hate', 'word'), ('spics', 'hate', 'word'),
  ('kike', 'hate', 'word'), ('kikes', 'hate', 'word'),
  ('wetback', 'hate', 'word'), ('wetbacks', 'hate', 'word'),
  ('towelhead', 'hate', 'word'), ('towelheads', 'hate', 'word'),
  ('raghead', 'hate', 'word'), ('ragheads', 'hate', 'word'),
  ('gook', 'hate', 'word'), ('gooks', 'hate', 'word'),
  ('islamophob', 'hate', 'prefix'),
  ('dirty arab', 'hate', 'phrase'), ('dirty arabs', 'hate', 'phrase'),
  ('dirty jew', 'hate', 'phrase'), ('dirty jews', 'hate', 'phrase'),
  ('sieg heil', 'hate', 'phrase'), ('heil hitler', 'hate', 'phrase'), ('white power', 'hate', 'phrase'),
  ('paedophil', 'sexual', 'prefix'), ('pornography', 'sexual', 'word'),
  ('blowjob', 'sexual', 'word'), ('handjob', 'sexual', 'word'), ('onlyfans', 'sexual', 'word')
on conflict (term) do nothing;

reset role;
