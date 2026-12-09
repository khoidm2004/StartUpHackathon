with c as (
  insert into public.companies (company_name, industries, hq_location, business_operating_locations, description)
  values (
    'Phở Tampere',
    '{Food & beverage}',
    'Tampere',
    '{Tampere}',
    'Fictional Vietnamese restaurant near Nokia Arena (demo)'
  )
  returning id
)
insert into public.business_profiles (
  company_id, business_type, street_address, postal_code, city, country_code,
  lat, lon, timezone, opening_hours, offerings, brand_voice, target_audience, languages
)
select
  c.id,
  'restaurant',
  'Esimerkkikatu 5',
  '33100',
  'Tampere',
  'FI',
  61.4960,
  23.7800,
  'Europe/Helsinki',
  '{
    "mon": [{"opens":"11:00","closes":"22:00"}],
    "tue": [{"opens":"11:00","closes":"22:00"}],
    "wed": [{"opens":"11:00","closes":"22:00"}],
    "thu": [{"opens":"11:00","closes":"22:00"}],
    "fri": [{"opens":"11:00","closes":"02:00"}],
    "sat": [{"opens":"11:00","closes":"02:00"}],
    "sun": [{"opens":"12:00","closes":"21:00"}]
  }'::jsonb,
  '[
    {"id":"pho-bo","name":"Phở bò","category":"soup","price_eur":15.9,"tags":["comfort","hot","late-night"],"photo_path":null,"photo_source_url":null},
    {"id":"banh-mi","name":"Bánh mì","category":"sandwich","price_eur":10.9,"tags":["lunch","game-day"],"photo_path":null,"photo_source_url":null},
    {"id":"pre-game-combo","name":"Pre-game combo: bánh mì + cà phê sữa đá","category":"combo","price_eur":13.9,"tags":["combo","game-day"],"photo_path":null,"photo_source_url":null},
    {"id":"bun-cha","name":"Bún chả","category":"noodles","price_eur":14.5,"tags":["lunch"],"photo_path":null,"photo_source_url":null},
    {"id":"goi-cuon","name":"Gỏi cuốn (3 kpl)","category":"starter","price_eur":8.9,"tags":["share","late-night"],"photo_path":null,"photo_source_url":null},
    {"id":"ca-phe-sua-da","name":"Cà phê sữa đá","category":"drink","price_eur":4.9,"tags":["drink"],"photo_path":null,"photo_source_url":null}
  ]'::jsonb,
  '{"tone":["warm","lively","local"],"do":["short sentences","mention Tampere","explain dish names briefly"],"dont":["discounts not on the menu","team logos","claims about being the best"],"emoji":true}'::jsonb,
  '{hockey fans,students,office lunch crowd,late-night crowd}',
  '{fi,en}'
from c;