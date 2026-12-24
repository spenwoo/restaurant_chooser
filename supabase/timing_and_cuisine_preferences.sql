-- Add restaurant timing and update the existing shared list from the revised spreadsheet.
alter table public.restaurants
  add column if not exists timing text not null default 'Reservation';

alter table public.restaurants
  drop constraint if exists restaurants_timing_check;
alter table public.restaurants
  add constraint restaurants_timing_check check (timing in ('Reservation', 'Walk-in'));

with target as (
  select cm.couple_id
  from public.couple_members cm
  join auth.users u on u.id = cm.user_id
  where lower(u.email) = 'spencerwoo4@gmail.com'
  limit 1
), timings(name, timing) as (values
  ('Naks', 'Reservation'), ('Bungalow', 'Reservation'), ('Nowon', 'Reservation'),
  ('Non La', 'Walk-in'), ('Salma', 'Walk-in'), ('Nou Nou', 'Walk-in'),
  ('Mokyo', 'Walk-in'), ('Toume', 'Reservation'), ('Thursday Kitchen', 'Walk-in'),
  ('Smor', 'Reservation'), ('Casa Adela', 'Walk-in'), ('Kisa', 'Walk-in'),
  ('Great NY Noodletown', 'Walk-in'), ('Gnoccheria on 4th', 'Walk-in'),
  ('Little Myanmar', 'Walk-in'), ('Paul''s Da Burger Joint', 'Walk-in'),
  ('Adda', 'Reservation'), ('Dhamaka', 'Reservation'), ('Upstate', 'Reservation'),
  ('JG Melon', 'Walk-in'), ('Rissotteria Melotti', 'Walk-in'), ('Hatsu', 'Reservation'),
  ('Takumi', 'Reservation'), ('Pasta Louise', 'Reservation'), ('Don Angie', 'Reservation'),
  ('Misi', 'Reservation'), ('Pangat', 'Walk-in'), ('The Dram Shop', 'Walk-in'),
  ('Chela', 'Walk-in'), ('Cho-ko', 'Walk-in'), ('Haile', 'Walk-in')
)
update public.restaurants r
set timing = timings.timing
from target, timings
where r.couple_id = target.couple_id
  and lower(trim(r.name)) = lower(trim(timings.name));
