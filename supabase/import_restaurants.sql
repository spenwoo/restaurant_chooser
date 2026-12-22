-- Imports Spencer and Becca's initial 31 restaurant picks.
-- Replace the invite-code placeholder with the code shown in the app's Account page,
-- then run once after the shared table has been created.
-- Existing restaurants with the same name in that couple are left unchanged.

-- The invite code is intentionally supplied here instead of either player's email.
-- Replace this value in both target lookups below.
-- REPLACE_WITH_INVITE_CODE

do $$
begin
  if not exists (
    select 1
    from public.couples c
    join public.couple_members cm on cm.couple_id = c.id
    where c.invite_code = 'REPLACE_WITH_INVITE_CODE'
  ) then
    raise exception 'Replace the invite-code placeholder with the shared table invite code shown in the app.';
  end if;
end $$;

with target as (
  select cm.couple_id, cm.user_id
  from public.couple_members cm
  join public.couples c on c.id = cm.couple_id
  where c.invite_code = 'REPLACE_WITH_INVITE_CODE'
  order by case when cm.player_name = 'You' then 0 else 1 end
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
