-- Extends the schema to satisfy FR-DA-01..05:
--   • matches.sport               (FR-DA-01)
--   • templates logo/colour/preset columns (FR-DA-03)
--   • team-logos storage bucket + policies (FR-DA-04)
--   • realtime publication on matches/templates (FR-DA-05)
--
-- Re-runnable.

-- ── matches ────────────────────────────────────────────────────────────────
alter table public.matches
  add column if not exists sport text not null default 'padel'
    check (sport in ('padel', 'pickleball', 'tennis'));

-- ── templates ──────────────────────────────────────────────────────────────
alter table public.templates
  add column if not exists team_a_logo_url  text,
  add column if not exists team_b_logo_url  text,
  add column if not exists team_a_color     text,
  add column if not exists team_b_color     text,
  -- Stream preset: which platform/handle/quality this template should default to.
  add column if not exists stream_platform  text,
  add column if not exists stream_handle    text,
  add column if not exists video_width      integer,
  add column if not exists video_height     integer,
  add column if not exists video_fps        integer,
  add column if not exists video_bitrate    integer;

-- ── team-logos storage bucket ──────────────────────────────────────────────
-- Public read (so the burned-in scoreboard can fetch the logo without an
-- auth header from the native side), owner-only write under {user_id}/* path.
insert into storage.buckets (id, name, public)
  values ('team-logos', 'team-logos', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "team-logos: public read"   on storage.objects;
drop policy if exists "team-logos: owner insert"  on storage.objects;
drop policy if exists "team-logos: owner update"  on storage.objects;
drop policy if exists "team-logos: owner delete"  on storage.objects;

create policy "team-logos: public read"
  on storage.objects for select
  using (bucket_id = 'team-logos');

create policy "team-logos: owner insert"
  on storage.objects for insert
  with check (
    bucket_id = 'team-logos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "team-logos: owner update"
  on storage.objects for update
  using (
    bucket_id = 'team-logos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "team-logos: owner delete"
  on storage.objects for delete
  using (
    bucket_id = 'team-logos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- ── realtime publication ───────────────────────────────────────────────────
-- Add matches & templates to the supabase_realtime publication so JS clients
-- can subscribe via supabase.channel(...).on('postgres_changes', ...).
-- Wrapped in a DO block because `alter publication ... add table` raises
-- "relation is already member of publication" on re-run.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches'
  ) then
    alter publication supabase_realtime add table public.matches;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'templates'
  ) then
    alter publication supabase_realtime add table public.templates;
  end if;
end $$;
