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

create index if not exists game_sessions_couple_status_idx on public.game_sessions(couple_id, status, created_at desc);
alter table public.game_sessions enable row level security;

create policy "Couple members can read game sessions" on public.game_sessions
  for select to authenticated using (public.is_couple_member(couple_id));
create policy "Couple members can start game sessions" on public.game_sessions
  for insert to authenticated with check (public.is_couple_member(couple_id) and started_by = auth.uid());
create policy "Couple members can update game sessions" on public.game_sessions
  for update to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));

grant select, insert, update on public.game_sessions to authenticated;

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_sessions') then
    alter publication supabase_realtime add table public.game_sessions;
  end if;
end $$;
