-- Media Library — a centralized, categorized library of images (team crests,
-- sponsor logos, player photos) the user uploads once and reuses across
-- scoreboards, overlays, and teams. Each row indexes one object in the `media`
-- storage bucket so the app can list / search / categorize / show usage / delete.
--
-- Run this in the Supabase SQL Editor. Re-runnable (IF NOT EXISTS + idempotent
-- policy creation), mirroring 0004_teams.sql and the 0002 storage pattern.

-- ── media table ────────────────────────────────────────────────────────────
create table if not exists public.media (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  category    text not null default 'crest'
              check (category in ('crest', 'sponsor', 'player', 'flag')),
  name        text not null default '',
  path        text not null,            -- object path within the `media` bucket
  url         text not null,            -- public URL (getPublicUrl)
  mime        text,
  size_bytes  bigint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists media_user_id_idx on public.media(user_id);
create index if not exists media_user_category_idx on public.media(user_id, category);

alter table public.media enable row level security;

drop policy if exists "media: owner read"   on public.media;
drop policy if exists "media: owner insert" on public.media;
drop policy if exists "media: owner update" on public.media;
drop policy if exists "media: owner delete" on public.media;

create policy "media: owner read"
  on public.media for select using (auth.uid() = user_id);
create policy "media: owner insert"
  on public.media for insert with check (auth.uid() = user_id);
create policy "media: owner update"
  on public.media for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "media: owner delete"
  on public.media for delete using (auth.uid() = user_id);

-- updated_at trigger (reuses public.set_updated_at from 0001_init.sql)
drop trigger if exists media_set_updated_at on public.media;
create trigger media_set_updated_at
  before update on public.media
  for each row execute function public.set_updated_at();

-- ── media storage bucket ───────────────────────────────────────────────────
-- Public-read so burned-in overlays / scoreboards can load the URLs; writes are
-- scoped to the owner by the first path segment ({user_id}/...), same as
-- team-logos in 0002_extend_data.sql.
insert into storage.buckets (id, name, public)
  values ('media', 'media', true)
  on conflict (id) do nothing;

drop policy if exists "media: public read"  on storage.objects;
drop policy if exists "media: owner insert" on storage.objects;
drop policy if exists "media: owner update" on storage.objects;
drop policy if exists "media: owner delete" on storage.objects;

create policy "media: public read"
  on storage.objects for select
  using (bucket_id = 'media');

create policy "media: owner insert"
  on storage.objects for insert
  with check (
    bucket_id = 'media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "media: owner update"
  on storage.objects for update
  using (
    bucket_id = 'media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "media: owner delete"
  on storage.objects for delete
  using (
    bucket_id = 'media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- ── realtime publication ───────────────────────────────────────────────────
-- Add `media` to supabase_realtime so JS clients get live insert/delete pushes
-- (subscribeMedia). Wrapped in a DO block because `alter publication ... add
-- table` raises "relation is already member of publication" on re-run.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'media'
  ) then
    alter publication supabase_realtime add table public.media;
  end if;
end $$;
