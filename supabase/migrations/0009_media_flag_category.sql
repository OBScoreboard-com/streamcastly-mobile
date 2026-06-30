-- Add the 'flag' category to the media library (user-provided flag images for
-- scoreboards, replacing emoji flags). Patches DBs that already ran 0008 with
-- the old three-value CHECK; 0008 itself now includes 'flag' for fresh installs.
--
-- Run in the Supabase SQL Editor. Idempotent: drops the auto-named inline CHECK
-- (media_category_check) and re-adds it with the expanded value set.

alter table public.media drop constraint if exists media_category_check;

alter table public.media
  add constraint media_category_check
  check (category in ('crest', 'sponsor', 'player', 'flag'));
