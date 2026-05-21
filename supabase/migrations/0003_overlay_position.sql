-- Adds an overlay anchor to templates. The overlay (a.k.a. scoreboard skin)
-- itself is already stored as scoreboard_id; this column captures *where on
-- the frame* it should be drawn. Values are a 6-point anchor:
--   top-left | top-center | top-right | bottom-left | bottom-center | bottom-right
--
-- Bottom-left preserves the historical native default.
--
-- Re-runnable.
alter table public.templates
  add column if not exists overlay_position text
    default 'bottom-left'
    check (overlay_position in (
      'top-left', 'top-center', 'top-right',
      'bottom-left', 'bottom-center', 'bottom-right'
    ));
