-- PadelScoreboard initial schema — run this in Supabase SQL Editor.
--
-- Two tables: templates (user-saved match presets) and matches (history of
-- played matches). Both scoped per user via RLS so a user can only see and
-- modify their own rows.
--
-- Re-runnable: uses CREATE TABLE IF NOT EXISTS + idempotent policy creation.

-- ── templates ──────────────────────────────────────────────────────────────
create table if not exists public.templates (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null,
  team_a        text not null default '',
  team_b        text not null default '',
  scoreboard_id text not null default 'classic-dark',
  golden_point  boolean not null default false,
  sets_to_win   integer not null default 2 check (sets_to_win between 1 and 5),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists templates_user_id_idx on public.templates(user_id);

alter table public.templates enable row level security;

drop policy if exists "templates: owner read"   on public.templates;
drop policy if exists "templates: owner insert" on public.templates;
drop policy if exists "templates: owner update" on public.templates;
drop policy if exists "templates: owner delete" on public.templates;

create policy "templates: owner read"
  on public.templates for select using (auth.uid() = user_id);
create policy "templates: owner insert"
  on public.templates for insert with check (auth.uid() = user_id);
create policy "templates: owner update"
  on public.templates for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "templates: owner delete"
  on public.templates for delete using (auth.uid() = user_id);

-- ── matches ────────────────────────────────────────────────────────────────
create table if not exists public.matches (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  template_id     uuid references public.templates(id) on delete set null,
  team_a          text not null default '',
  team_b          text not null default '',
  final_score     jsonb not null default '{}'::jsonb,
  set_history     jsonb not null default '[]'::jsonb,
  winner          text check (winner in ('A','B') or winner is null),
  golden_point    boolean not null default false,
  duration_sec    integer not null default 0,
  streamed_to     text,
  ended_at        timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

create index if not exists matches_user_id_ended_at_idx
  on public.matches(user_id, ended_at desc);

alter table public.matches enable row level security;

drop policy if exists "matches: owner read"   on public.matches;
drop policy if exists "matches: owner insert" on public.matches;
drop policy if exists "matches: owner update" on public.matches;
drop policy if exists "matches: owner delete" on public.matches;

create policy "matches: owner read"
  on public.matches for select using (auth.uid() = user_id);
create policy "matches: owner insert"
  on public.matches for insert with check (auth.uid() = user_id);
create policy "matches: owner update"
  on public.matches for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "matches: owner delete"
  on public.matches for delete using (auth.uid() = user_id);

-- updated_at trigger for templates
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists templates_set_updated_at on public.templates;
create trigger templates_set_updated_at
  before update on public.templates
  for each row execute function public.set_updated_at();
