-- One fixed pair shares one permanent restaurant/game pool.
-- The first existing couple is reused so its restaurant and game history stay attached.

create or replace function public.ensure_shared_table()
returns table (couple_id uuid, player_name text, invite_code text)
language plpgsql security definer set search_path = public
as $$
declare
  caller_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  caller_name text;
  shared_id uuid;
  shared_code text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  caller_name := case caller_email
    when 'spencerwoo4@gmail.com' then 'You'
    when 'beccadriever@gmail.com' then 'Becca'
    else null
  end;
  if caller_name is null then raise exception 'This login is not part of this table'; end if;

  select c.id, c.invite_code into shared_id, shared_code
  from public.couples c order by c.created_at, c.id limit 1;
  if shared_id is null then
    shared_code := 'SPENCER-BECCA';
    insert into public.couples(invite_code) values (shared_code)
    returning id into shared_id;
  end if;

  insert into public.couple_members(couple_id, user_id, player_name)
  values (shared_id, auth.uid(), caller_name)
  on conflict (user_id) do update
    set couple_id = excluded.couple_id, player_name = excluded.player_name;

  return query select shared_id, caller_name, shared_code;
end $$;

revoke execute on function public.create_couple(text) from public, anon, authenticated;
revoke execute on function public.join_couple(text, text) from public, anon, authenticated;
grant execute on function public.ensure_shared_table() to authenticated;

drop policy if exists "Couple members can add restaurants" on public.restaurants;
create policy "Couple members can add restaurants" on public.restaurants
  for insert to authenticated
  with check (public.is_couple_member(couple_id) and added_by = auth.uid() and approved = false);

drop policy if exists "Couple members can delete restaurants" on public.restaurants;
drop policy if exists "Members can pass on pending restaurant submissions" on public.restaurants;
create policy "Members can pass on pending restaurant submissions" on public.restaurants
  for delete to authenticated
  using (public.is_couple_member(couple_id) and approved = false and added_by <> auth.uid());

revoke update on public.restaurants from authenticated;
grant update (visited, note) on public.restaurants to authenticated;

create or replace function public.approve_restaurant(target_restaurant uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare suggestion public.restaurants%rowtype;
begin
  select * into suggestion from public.restaurants where id = target_restaurant for update;
  if suggestion.id is null then raise exception 'Restaurant suggestion not found'; end if;
  if not public.is_couple_member(suggestion.couple_id) then raise exception 'Not allowed'; end if;
  if suggestion.added_by = auth.uid() then raise exception 'The other player must approve this restaurant'; end if;
  if suggestion.approved then raise exception 'Restaurant is already approved'; end if;
  update public.restaurants set approved = true where id = target_restaurant;
end $$;

grant execute on function public.approve_restaurant(uuid) to authenticated;

create table if not exists public.restaurant_removal_requests (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  restaurant_id uuid references public.restaurants(id) on delete set null,
  restaurant_name text not null,
  cuisine text not null,
  neighborhood text not null,
  style text not null,
  outdoor text not null,
  requested_by uuid not null references auth.users(id),
  decided_by uuid references auth.users(id),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create index if not exists restaurant_removal_requests_pending_idx
  on public.restaurant_removal_requests(couple_id, created_at desc) where status = 'pending';
create unique index if not exists one_pending_removal_per_restaurant
  on public.restaurant_removal_requests(restaurant_id) where status = 'pending';

alter table public.restaurant_removal_requests enable row level security;
drop policy if exists "Couple members can read removal requests" on public.restaurant_removal_requests;
create policy "Couple members can read removal requests" on public.restaurant_removal_requests
  for select to authenticated using (public.is_couple_member(couple_id));
grant select on public.restaurant_removal_requests to authenticated;
revoke insert, update, delete on public.restaurant_removal_requests from anon, authenticated;

create or replace function public.request_restaurant_removal(target_restaurant uuid)
returns uuid language plpgsql security definer set search_path = public
as $$
declare item public.restaurants%rowtype; request_id uuid;
begin
  select * into item from public.restaurants where id = target_restaurant for update;
  if item.id is null or not public.is_couple_member(item.couple_id) then raise exception 'Restaurant not found'; end if;
  if not item.approved then raise exception 'Only approved restaurants can be removed this way'; end if;
  insert into public.restaurant_removal_requests(couple_id, restaurant_id, restaurant_name, cuisine, neighborhood, style, outdoor, requested_by)
  values (item.couple_id, item.id, item.name, item.cuisine, item.neighborhood, item.style, item.outdoor, auth.uid())
  returning id into request_id;
  return request_id;
end $$;

create or replace function public.decide_restaurant_removal(request_id uuid, approve boolean)
returns void language plpgsql security definer set search_path = public
as $$
declare removal public.restaurant_removal_requests%rowtype;
begin
  select * into removal from public.restaurant_removal_requests where id = request_id for update;
  if removal.id is null or not public.is_couple_member(removal.couple_id) then raise exception 'Removal request not found'; end if;
  if removal.status <> 'pending' then raise exception 'Removal request was already decided'; end if;
  if removal.requested_by = auth.uid() then raise exception 'The other player must decide this request'; end if;

  if approve then
    delete from public.restaurants where id = removal.restaurant_id and couple_id = removal.couple_id;
    update public.restaurant_removal_requests
      set status = 'approved', decided_by = auth.uid(), decided_at = now()
      where id = request_id;
  else
    update public.restaurant_removal_requests
      set status = 'rejected', decided_by = auth.uid(), decided_at = now()
      where id = request_id;
  end if;
end $$;

grant execute on function public.request_restaurant_removal(uuid) to authenticated;
grant execute on function public.decide_restaurant_removal(uuid, boolean) to authenticated;

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'restaurant_removal_requests') then
    alter publication supabase_realtime add table public.restaurant_removal_requests;
  end if;
end $$;
