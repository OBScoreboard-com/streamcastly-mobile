-- 0011: server-side subscription state, maintained by the RevenueCat webhook
-- (supabase/functions/revenuecat-webhook). Run by hand in the SQL editor.
--
-- Two tables:
--   subscriptions        one row per user — the CURRENT subscription state
--   subscription_events  append-only log of every webhook event (audit/debug;
--                        also dedupes redelivered events by event id)
--
-- The app keeps reading entitlements from the RevenueCat SDK for gating; these
-- tables are the server-side source of truth (analytics, support, future
-- server-enforced limits via RLS).

create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rc_original_app_user_id text,
  product_id text,
  plan text,                                   -- hobby | studio | pro (derived)
  entitlement_ids text[] default '{}',
  status text not null default 'free',         -- trialing | active | cancelled |
                                               -- billing_issue | paused | expired | free
  period_type text,                            -- TRIAL | INTRO | NORMAL
  store text,                                  -- APP_STORE | PLAY_STORE | ...
  environment text,                            -- SANDBOX | PRODUCTION
  will_renew boolean default true,
  purchased_at timestamptz,
  current_period_ends_at timestamptz,
  unsubscribe_detected_at timestamptz,
  billing_issue_detected_at timestamptz,
  last_event_type text,
  last_event_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.subscription_events (
  id bigint generated always as identity primary key,
  rc_event_id text unique,                     -- RevenueCat event.id (dedupe)
  user_id uuid,                                -- null when app_user_id isn't a user uuid
  event_type text not null,
  product_id text,
  environment text,
  raw jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists subscription_events_user_idx
  on public.subscription_events (user_id, created_at desc);

alter table public.subscriptions enable row level security;
alter table public.subscription_events enable row level security;

-- Users may READ their own subscription; all writes go through the webhook
-- function, which uses the service-role key and bypasses RLS. No insert/update
-- policies on purpose.
do $$ begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'subscriptions'
      and policyname = 'subscriptions_select_own'
  ) then
    create policy subscriptions_select_own on public.subscriptions
      for select using (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'subscription_events'
      and policyname = 'subscription_events_select_own'
  ) then
    create policy subscription_events_select_own on public.subscription_events
      for select using (auth.uid() = user_id);
  end if;
end $$;
