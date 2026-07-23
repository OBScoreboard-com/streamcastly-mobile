-- Track when a stream last went live, so Home can show "Last streamed 2 days
-- ago" alongside the created timestamp. Written by setTemplateStatus(id,'live').
-- Idempotent: safe to re-run in the SQL editor.

alter table public.templates
  add column if not exists last_streamed_at timestamptz;

-- Backfill: rows that already went live at least once have no history, so this
-- stays null until their next broadcast. Nothing to seed.
