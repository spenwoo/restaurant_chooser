-- Imports Spencer and Becca's initial 31 restaurant picks into their one shared pool.
-- Existing restaurants with the same name in that pool are left unchanged.

with target as (
  select cm.couple_id, cm.user_id
  from public.couple_members cm
  join public.couples c on c.id = cm.couple_id
  join auth.users u on u.id = cm.user_id
  where lower(u.email) = 'spencerwoo4@gmail.com'
  limit 1
), imported(name, cuisine, neighborhood, distance, style, outdoor) as (
  values
    ('Naks', 'Filipino', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Bungalow', 'Indian', 'East Village', 'Far', 'Fancy', 'indoor'),
    ('Nowon', 'Korean', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Non La', 'Vietnamese', 'East Village', 'Far', 'Casual', 'both'),
    ('Salma', 'Mediterranean', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Nou Nou', 'Chinese', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Mokyo', 'Korean', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Toume', 'Chinese', 'East Village', 'Far', 'Fancy', 'indoor'),
    ('Thursday Kitchen', 'Korean', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Smor', 'Scandinavian', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Casa Adela', 'Puerto Rican', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Kisa', 'Korean', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Great NY Noodletown', 'Chinese', 'Chinatown', 'Far', 'Casual', 'indoor'),
    ('Gnoccheria on 4th', 'Italian', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Little Myanmar', 'Burmese', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Paul''s Da Burger Joint', 'American', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Adda', 'Indian', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Dhamaka', 'Indian', 'Lower East Side', 'Far', 'Casual', 'indoor'),
    ('Upstate', 'Seafood', 'East Village', 'Far', 'Casual', 'both'),
    ('JG Melon', 'American', 'Upper East Side', 'Far', 'Casual', 'both'),
    ('Rissotteria Melotti', 'Italian', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Hatsu', 'Japanese', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Takumi', 'Japanese', 'East Village', 'Far', 'Fancy', 'indoor'),
    ('Pasta Louise', 'Italian', 'Park Slope', 'Close', 'Casual', 'both'),
    ('Don Angie', 'American', 'West Village', 'Far', 'Fancy', 'both'),
    ('Misi', 'Italian', 'Williamsburg', 'Far', 'Fancy', 'indoor'),
    ('Pangat', 'Indian', 'Park Slope', 'Close', 'Casual', 'indoor'),
    ('The Dram Shop', 'American', 'Park Slope', 'Close', 'Casual', 'indoor'),
    ('Chela', 'Mexican', 'Park Slope', 'Close', 'Casual', 'indoor'),
    ('Cho-ko', 'Japanese', 'East Village', 'Far', 'Casual', 'indoor'),
    ('Haile', 'Ethiopian', 'East Village', 'Far', 'Casual', 'indoor')
)
insert into public.restaurants(couple_id, name, cuisine, neighborhood, style, outdoor, distance, approved, added_by)
select target.couple_id, imported.name, imported.cuisine, imported.neighborhood,
       imported.style, imported.outdoor, imported.distance, true, target.user_id
from target cross join imported
where not exists (
  select 1 from public.restaurants existing
  where existing.couple_id = target.couple_id
    and lower(trim(existing.name)) = lower(trim(imported.name))
);
