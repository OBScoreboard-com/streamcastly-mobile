-- Teams — a reusable library of teams (name, nickname, sport, crest) the user
-- can search/select when building a template or starting a stream.
-- Run this in the Supabase SQL Editor. Re-runnable (IF NOT EXISTS + idempotent
-- policy creation), mirroring 0001_init.sql.

create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null default '',
  nickname    text not null default '',
  sport       text not null default 'padel',
  crest_url   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists teams_user_id_idx on public.teams(user_id);

alter table public.teams enable row level security;

drop policy if exists "teams: owner read"   on public.teams;
drop policy if exists "teams: owner insert" on public.teams;
drop policy if exists "teams: owner update" on public.teams;
drop policy if exists "teams: owner delete" on public.teams;

create policy "teams: owner read"
  on public.teams for select using (auth.uid() = user_id);
create policy "teams: owner insert"
  on public.teams for insert with check (auth.uid() = user_id);
create policy "teams: owner update"
  on public.teams for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "teams: owner delete"
  on public.teams for delete using (auth.uid() = user_id);

-- updated_at trigger (reuses public.set_updated_at from 0001_init.sql)
drop trigger if exists teams_set_updated_at on public.teams;
create trigger teams_set_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();
