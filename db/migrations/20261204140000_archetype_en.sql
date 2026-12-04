set role brb_admin;

-- Libellé et description des types de récit en anglais (interface /en). null : le texte français est affiché.
alter table archetype
  add column label_en varchar(40) constraint archetype_label_en_check check (length(trim(label_en)) between 1 and 40),
  add column description_en varchar(200);

grant update (label_en, description_en) on archetype to brb_app;

-- Traduction des types existants (par slug : identique en production et dans la base des tests).
update archetype set label_en = t.label_en, description_en = t.description_en
from (values
  ('slow_travel_photography', 'Slow travel & photography', 'Taking your time, lingering and taking photos'),
  ('solo_architecture', 'Solo architecture', 'Alone, discovering buildings and cities'),
  ('culinary_heritage', 'Culinary heritage', 'Traditional recipes, local produce and know-how'),
  ('mountain_trek', 'Mountain trek', 'Multi-day treks at altitude'),
  ('itinerance', 'Roaming', 'Travelling from town to town'),
  ('road_trip', 'Road trip', 'On the road by car or van, stop after stop'),
  ('backpacking', 'Backpacking', 'Small budget, youth hostels and encounters'),
  ('city_break', 'City break', 'A few intense days in a big city'),
  ('beach_relax', 'Beach & relaxation', 'Sun, sea and days without an alarm clock'),
  ('island_hopping', 'Island hopping', 'From one island to the next by boat or plane'),
  ('family', 'Family trip', 'Activities for young and old, at a gentle pace'),
  ('romantic', 'Romantic getaway', 'A trip for two, intimate places and sunsets'),
  ('with_friends', 'With friends', 'Group activities, good food and nights out'),
  ('culture_museums', 'Culture & museums', 'Museums, monuments and local history'),
  ('street_food', 'Street food', 'Markets, stalls and specialities to eat on the go'),
  ('wine_terroir', 'Wine & local produce', 'Vineyards, tastings and local produce'),
  ('wildlife', 'Nature & wildlife', 'National parks, safaris and animal watching'),
  ('hiking', 'Hiking', 'Day trails, panoramic views and mountain huts'),
  ('winter_sports', 'Skiing & snow', 'Resorts, slopes and chalets in winter'),
  ('water_sports', 'Diving & surfing', 'Diving and surf spots, water sports'),
  ('cycling', 'By bike', 'Cycle routes, stages powered by your legs'),
  ('train_journey', 'Train journey', 'Main lines and scenic trains, no planes'),
  ('festivals_nightlife', 'Festivals & nightlife', 'Festivals, concerts and nightlife'),
  ('wellness', 'Wellness & spa', 'Hot springs, spas and retreats to recharge'),
  ('spiritual', 'Spirituality', 'Temples, pilgrimages and sacred places'),
  ('luxury', 'Luxury travel', 'Exceptional hotels, starred restaurants and tailor-made service'),
  ('digital_nomad', 'Digital nomad', 'Working while travelling: coworking spaces, cafés and long stays'),
  ('mythes_religions', 'Myths & religions', 'A trip centred on the religious culture and myths surrounding the history of the destination')
) as t (slug, label_en, description_en)
where archetype.slug = t.slug;

reset role;
