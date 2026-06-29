-- Stream Castly: stacked, live-editable overlays on templates.
--
-- We keep the existing `templates` table (no rename to `streams`) and extend it
-- in place so a template can carry:
--   status        'draft' | 'live' | 'previous'   (Home filter tabs)
--   description   free text shown on the stream card / detail hub
--   overlays      jsonb array — the overlay STACK. Each element:
--                   { instanceId, catalogId, category, position,
--                     theme, visible, fields }
--                 Replaces the single scoreboard_id + overlay_position model.
--   scoring_config jsonb — sport-driven scoring. Supersedes the padel-only
--                 golden_point / sets_to_win columns (kept + mirrored for now).
--
-- The old flat columns (scoreboard_id, overlay_position, golden_point,
-- sets_to_win) are intentionally NOT dropped — current screens still read them.
-- They are backfilled into the new jsonb shapes below.
--
-- Re-runnable.

alter table public.templates
  add column if not exists status text
    default 'draft'
    check (status in ('draft', 'live', 'previous'));

alter table public.templates add column if not exists description text;
alter table public.templates add column if not exists overlays jsonb default '[]'::jsonb;
alter table public.templates add column if not exists scoring_config jsonb default '{}'::jsonb;

-- Existing rows predate `status`; treat them all as drafts.
update public.templates set status = 'draft' where status is null;

-- Backfill the overlay STACK from the legacy single-scoreboard model. Every
-- sports template with a scoreboard becomes a one-element stack.
update public.templates
set overlays = jsonb_build_array(
  jsonb_build_object(
    'instanceId', gen_random_uuid()::text,
    'catalogId',  scoreboard_id,
    'category',   'scoreboard',
    'position',   coalesce(overlay_position, 'bottom-left'),
    'theme',      null,
    'visible',    true,
    'fields',     '{}'::jsonb
  )
)
where stream_type = 'sports'
  and scoreboard_id is not null
  and (overlays is null or overlays = '[]'::jsonb);

-- Backfill scoring_config from the legacy padel flags.
update public.templates
set scoring_config = jsonb_build_object(
  'goldenPoint', coalesce(golden_point, false),
  'setsToWin',   coalesce(sets_to_win, 2)
)
where stream_type = 'sports'
  and (scoring_config is null or scoring_config = '{}'::jsonb);
