-- Match history: store the public "watch" URL of the broadcast so the history
-- list can link straight to it (YouTube watch URL, twitch.tv/<login>, etc.).
-- Idempotent — safe to re-run in the Supabase SQL editor.

alter table if exists public.matches
  add column if not exists watch_url text;
