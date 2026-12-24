create extension if not exists pgcrypto;

create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.couple_members (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  player_name text not null check (player_name in ('You', 'Becca')),
  joined_at timestamptz not null default now(),
  primary key (couple_id, user_id),
  unique (user_id)
);

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  name text not null,
  cuisine text not null,
  neighborhood text not null,
  style text not null check (style in ('Fancy', 'Casual')),
  outdoor text not null check (outdoor in ('both', 'indoor', 'outdoor')),
  distance text not null check (distance in ('Close', 'Far')),
  timing text not null default 'Reservation' check (timing in ('Reservation', 'Walk-in')),
  note text not null default '',
  visited date,
  approved boolean not null default false,
  added_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  started_by uuid not null references auth.users(id),
  winner_restaurant_id uuid references public.restaurants(id) on delete set null,
  winner_name text not null,
  winner_cuisine text not null,
  winner_neighborhood text not null,
  removed jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default now()
);

create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  started_by uuid not null references auth.users(id),
  starter_name text not null check (starter_name in ('You', 'Becca')),
  current_player text not null check (current_player in ('You', 'Becca')),
  round smallint not null default 0 check (round in (0, 1)),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  candidates jsonb not null,
  removed jsonb not null default '[]'::jsonb,
  winner jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists restaurants_couple_created_idx on public.restaurants(couple_id, created_at desc);
create index if not exists games_couple_played_idx on public.games(couple_id, played_at desc);
create index if not exists game_sessions_couple_status_idx on public.game_sessions(couple_id, status, created_at desc);

create or replace function public.is_couple_member(target_couple uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.couple_members where couple_id = target_couple and user_id = auth.uid()) $$;

create or replace function public.create_couple(player_name text)
returns table (couple_id uuid, invite_code text)
language plpgsql security definer set search_path = public
as $$
declare new_id uuid; new_code text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if player_name not in ('You', 'Becca') then raise exception 'Choose a player name'; end if;
  if exists(select 1 from public.couple_members where user_id = auth.uid()) then raise exception 'This account already belongs to a couple'; end if;
  loop
    new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    exit when not exists(select 1 from public.couples where couples.invite_code = new_code);
  end loop;
  insert into public.couples(invite_code) values(new_code) returning id into new_id;
  insert into public.couple_members(couple_id, user_id, player_name) values(new_id, auth.uid(), player_name);
  return query select new_id, new_code;
end $$;

create or replace function public.join_couple(code text, player_name text)
returns table (couple_id uuid, invite_code text)
language plpgsql security definer set search_path = public
as $$
declare target public.couples%rowtype; member_count integer; desired_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if player_name not in ('You', 'Becca') then raise exception 'Choose a player name'; end if;
  desired_name := player_name;
  if exists(select 1 from public.couple_members where user_id = auth.uid()) then raise exception 'This account already belongs to a couple'; end if;
  select * into target from public.couples where couples.invite_code = upper(trim(code)) for update;
  if target.id is null then raise exception 'Invite code not found'; end if;
  select count(*) into member_count from public.couple_members where couple_members.couple_id = target.id;
  if member_count >= 2 then raise exception 'This couple already has two players'; end if;
  if exists(select 1 from public.couple_members where couple_members.couple_id = target.id and couple_members.player_name = desired_name) then raise exception 'That player name is already taken'; end if;
  insert into public.couple_members(couple_id, user_id, player_name) values(target.id, auth.uid(), player_name);
  return query select target.id, target.invite_code;
end $$;

alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.restaurants enable row level security;
alter table public.games enable row level security;
alter table public.game_sessions enable row level security;

drop policy if exists "Couple members can read their couple" on public.couples;
create policy "Couple members can read their couple" on public.couples for select to authenticated using (public.is_couple_member(id));

drop policy if exists "Members can read their membership" on public.couple_members;
create policy "Members can read their membership" on public.couple_members for select to authenticated using (user_id = auth.uid() or public.is_couple_member(couple_id));

drop policy if exists "Couple members can read restaurants" on public.restaurants;
create policy "Couple members can read restaurants" on public.restaurants for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Couple members can add restaurants" on public.restaurants;
create policy "Couple members can add restaurants" on public.restaurants for insert to authenticated with check (public.is_couple_member(couple_id) and added_by = auth.uid());
drop policy if exists "Couple members can update restaurants" on public.restaurants;
create policy "Couple members can update restaurants" on public.restaurants for update to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
drop policy if exists "Couple members can delete restaurants" on public.restaurants;
create policy "Couple members can delete restaurants" on public.restaurants for delete to authenticated using (public.is_couple_member(couple_id));

drop policy if exists "Couple members can read games" on public.games;
create policy "Couple members can read games" on public.games for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Couple members can add games" on public.games;
create policy "Couple members can add games" on public.games for insert to authenticated with check (public.is_couple_member(couple_id) and started_by = auth.uid());

drop policy if exists "Couple members can read game sessions" on public.game_sessions;
create policy "Couple members can read game sessions" on public.game_sessions for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Couple members can start game sessions" on public.game_sessions;
create policy "Couple members can start game sessions" on public.game_sessions for insert to authenticated with check (public.is_couple_member(couple_id) and started_by = auth.uid());
drop policy if exists "Couple members can update game sessions" on public.game_sessions;
create policy "Couple members can update game sessions" on public.game_sessions for update to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));

grant usage on schema public to authenticated;
grant select on public.couples, public.couple_members to authenticated;
grant select, insert, update, delete on public.restaurants to authenticated;
grant select, insert on public.games to authenticated;
grant select, insert, update on public.game_sessions to authenticated;
grant execute on function public.create_couple(text) to authenticated;
grant execute on function public.join_couple(text, text) to authenticated;
grant execute on function public.is_couple_member(uuid) to authenticated;

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'restaurants') then
    alter publication supabase_realtime add table public.restaurants;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'games') then
    alter publication supabase_realtime add table public.games;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_sessions') then
    alter publication supabase_realtime add table public.game_sessions;
  end if;
end $$;
