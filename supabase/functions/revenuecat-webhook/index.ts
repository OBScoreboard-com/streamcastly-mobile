// RevenueCat webhook receiver — keeps public.subscriptions/subscription_events
// in sync with every purchase-lifecycle event (trials, renewals, cancellation,
// billing issues, expiration) plus optional paywall UI events.
//
// DEPLOY (JWT verification must be OFF — RevenueCat is not a Supabase user;
// the request is authenticated by the shared Authorization header instead):
//   supabase secrets set REVENUECAT_WEBHOOK_AUTH="<value pasted in RC dashboard>"
//   supabase functions deploy revenuecat-webhook --no-verify-jwt
//
// RevenueCat dashboard → Integrations → Webhooks:
//   URL:            https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook
//   Authorization:  the same REVENUECAT_WEBHOOK_AUTH value, verbatim
//
// Payload shape: {api_version: "1.0", event: {...}} — see
// https://www.revenuecat.com/docs/integrations/webhooks

import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {'Content-Type': 'application/json'},
  });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The app logs into RevenueCat with the Supabase user id, so app_user_id is
// normally that uuid. Events can also carry anonymous ids ($RCAnonymousID:…) —
// scan the id + aliases for the first uuid.
function resolveUserId(event: Record<string, unknown>): string | null {
  const candidates = [
    event.app_user_id,
    event.original_app_user_id,
    ...(Array.isArray(event.aliases) ? event.aliases : []),
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && UUID_RE.test(c)) return c.toLowerCase();
  }
  return null;
}

// Mirror of the app's tierForProductId (billing/config.js).
function planFor(productId: string | null, entitlements: string[]): string | null {
  const hay = [(productId ?? ''), ...entitlements].join(' ').toLowerCase();
  if (hay.includes('pro')) return 'pro';
  if (hay.includes('studio')) return 'studio';
  if (hay.includes('hobby')) return 'hobby';
  return null;
}

const ms = (v: unknown): string | null =>
  typeof v === 'number' && v > 0 ? new Date(v).toISOString() : null;

// Paywall UI telemetry — logged to subscription_events, never touches state.
const PAYWALL_EVENTS = new Set([
  'PAYWALL_IMPRESSION',
  'PAYWALL_CLOSE',
  'PAYWALL_CANCEL',
  'PAYWALL_EXIT_OFFER',
  'PAYWALL_COMPONENT_INTERACTED',
]);

Deno.serve(async req => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  const expected = Deno.env.get('REVENUECAT_WEBHOOK_AUTH') ?? '';
  if (!expected) return json({error: 'Webhook auth not configured'}, 500);
  if ((req.headers.get('Authorization') ?? '') !== expected) {
    return json({error: 'Unauthorized'}, 401);
  }

  let payload: {event?: Record<string, unknown>};
  try {
    payload = await req.json();
  } catch {
    return json({error: 'Invalid JSON'}, 400);
  }
  const event = payload?.event;
  if (!event || typeof event.type !== 'string') return json({error: 'No event'}, 400);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const type = event.type as string;
  const userId = resolveUserId(event);
  const productId = (event.product_id as string) ?? null;
  const environment = (event.environment as string) ?? null;

  // 1. Append to the audit log. rc_event_id is unique — a redelivered event
  //    hits the conflict and inserts nothing (empty .select() result), which
  //    also tells us to skip the state update below: replaying an old event
  //    must never regress current state.
  const {data: logged, error: logError} = await admin
    .from('subscription_events')
    .upsert(
      {
        rc_event_id: (event.id as string) ?? crypto.randomUUID(),
        user_id: userId,
        event_type: type,
        product_id: productId,
        environment,
        raw: event,
      },
      {onConflict: 'rc_event_id', ignoreDuplicates: true},
    )
    .select('rc_event_id');
  if (logError) return json({error: `Log failed: ${logError.message}`}, 500);
  const isDuplicate = !logged || logged.length === 0;
  if (isDuplicate) return json({ok: true, duplicate: true});

  // 2. State changes — only for purchase-lifecycle events tied to a real user.
  if (type === 'TEST' || PAYWALL_EVENTS.has(type)) return json({ok: true, logged: type});
  if (!userId) return json({ok: true, skipped: 'no user uuid on event'});

  const entitlements = Array.isArray(event.entitlement_ids)
    ? (event.entitlement_ids as string[])
    : [];
  const periodType = (event.period_type as string) ?? null;

  const status = (() => {
    switch (type) {
      case 'INITIAL_PURCHASE':
      case 'RENEWAL':
      case 'UNCANCELLATION':
      case 'PRODUCT_CHANGE':
      case 'TRANSFER':
      case 'NON_RENEWING_PURCHASE': // one-time purchase (e.g. Lifetime)
        return periodType === 'TRIAL' ? 'trialing' : 'active';
      case 'CANCELLATION':
        // Auto-renew turned off — access continues until expiration.
        return 'cancelled';
      case 'BILLING_ISSUE':
        return 'billing_issue';
      case 'SUBSCRIPTION_PAUSED':
        return 'paused';
      case 'EXPIRATION':
        return 'expired';
      default:
        return null; // unknown/other events: log only
    }
  })();
  if (!status) return json({ok: true, logged: type});

  // Out-of-order guard: RevenueCat retries can arrive late — never let an
  // older event overwrite state written by a newer one.
  const eventAt = ms(event.event_timestamp_ms);
  if (eventAt) {
    const {data: existing} = await admin
      .from('subscriptions')
      .select('last_event_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (existing?.last_event_at && new Date(existing.last_event_at) > new Date(eventAt)) {
      return json({ok: true, stale: true});
    }
  }

  const expired = status === 'expired';
  const row = {
    user_id: userId,
    rc_original_app_user_id: (event.original_app_user_id as string) ?? null,
    product_id: productId,
    plan: expired ? null : planFor(productId, entitlements),
    entitlement_ids: expired ? [] : entitlements,
    status,
    period_type: periodType,
    store: (event.store as string) ?? null,
    environment,
    // Lifetime/one-time purchases don't renew; they also have no expiration.
    will_renew:
      (status === 'trialing' || status === 'active') && type !== 'NON_RENEWING_PURCHASE',
    purchased_at: ms(event.purchased_at_ms),
    current_period_ends_at: ms(event.expiration_at_ms),
    unsubscribe_detected_at: type === 'CANCELLATION' ? ms(event.event_timestamp_ms) : null,
    billing_issue_detected_at: type === 'BILLING_ISSUE' ? ms(event.event_timestamp_ms) : null,
    last_event_type: type,
    last_event_at: ms(event.event_timestamp_ms) ?? new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const {error} = await admin.from('subscriptions').upsert(row, {onConflict: 'user_id'});
  if (error) return json({error: `Upsert failed: ${error.message}`}, 500);

  return json({ok: true, user_id: userId, status});
});
