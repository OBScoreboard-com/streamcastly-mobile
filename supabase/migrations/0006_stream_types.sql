-- Stream Castly: sport-aware + common (non-sport) streaming.
--
-- A template is now either a SPORT template (a sport + scoreboard + teams) or a
-- COMMON template (a set of broadcast overlays — countdown, ticker, subscribe
-- pop-up, matchup intro). New columns:
--   stream_type   'sports' | 'common'                (existing rows = 'sports')
--   sport         padel | tennis | badminton | pickleball | tabletennis
--   common_config jsonb map of overlayId -> { enabled, theme, ...fields }
--   sponsor_logos jsonb array of uploaded sponsor logo URLs (padel board)
--   flag_a/flag_b per-player emoji flags (optional)
--   seed_a/seed_b per-player seed labels (optional)
--
-- Re-runnable.
alter table public.templates
  add column if not exists stream_type text
    default 'sports'
    check (stream_type in ('sports', 'common'));

alter table public.templates add column if not exists sport text;
alter table public.templates add column if not exists common_config jsonb default '{}'::jsonb;
alter table public.templates add column if not exists sponsor_logos jsonb default '[]'::jsonb;
alter table public.templates add column if not exists flag_a text;
alter table public.templates add column if not exists flag_b text;
alter table public.templates add column if not exists seed_a text;
alter table public.templates add column if not exists seed_b text;

-- Backfill: every pre-existing template was a padel sport stream.
update public.templates set stream_type = 'sports' where stream_type is null;
update public.templates set sport = 'padel' where sport is null and stream_type = 'sports';

-- ── matches.sport ───────────────────────────────────────────────────────────
-- The original CHECK (0002) only allowed padel/pickleball/tennis. Saving a
-- badminton or table-tennis match to history would otherwise fail the insert.
-- Widen it to the full Stream Castly sport set. (The default name for the
-- column check added in 0002 is matches_sport_check.)
alter table public.matches drop constraint if exists matches_sport_check;
alter table public.matches
  add constraint matches_sport_check
  check (sport in ('padel', 'tennis', 'pickleball', 'badminton', 'tabletennis'));
