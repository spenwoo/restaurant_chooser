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

grant execute on function public.create_couple(text) to authenticated;
