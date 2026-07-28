import { Platform } from 'react-native';

// RevenueCat configuration.
//
// Paste the PUBLIC SDK keys from RevenueCat → Project settings → API keys.
// (These are safe to ship in the app binary; they are not secret keys.)
// Until both are filled in, billing runs in "unconfigured" mode: the paywall
// explains itself and no SDK calls are made, so the app works normally.
export const REVENUECAT_APPLE_API_KEY = 'test_PivBEcGVDIINzdGdiygbBNidHaA';
export const REVENUECAT_GOOGLE_API_KEY = '';

// ── MASTER SWITCH ──────────────────────────────────────────────────────────
// While false: the SDK is never configured, the Settings entry is hidden, plan
// limits don't apply (everything is unlimited), and the onboarding plan intent
// never opens the paywall.
//
// ENABLED with the RevenueCat *Test Store* key above (test_…): purchases run
// against RevenueCat's simulated store — no App Store Connect products needed
// to exercise the full paywall/entitlement flow. Before release, replace the
// keys with the real appl_/goog_ public SDK keys (see docs/revenuecat-setup.md).
export const BILLING_ENABLED = true;

export function billingApiKey() {
  return Platform.OS === 'ios' ? REVENUECAT_APPLE_API_KEY : REVENUECAT_GOOGLE_API_KEY;
}

export function isBillingConfigured() {
  return BILLING_ENABLED && billingApiKey().length > 0;
}

// RevenueCat entitlement identifier → app tier. Keys must match the dashboard
// EXACTLY (identifiers are immutable there — extend this map rather than
// recreating entitlements). Listed highest tier first: when several are
// active, the first match wins.
export const ENTITLEMENT_TIERS = {
  'Stream Castly Pro': 'pro', // live dashboard entitlement (single-plan model)
  pro: 'pro',
  studio: 'studio',
  hobby: 'hobby',
};

// Per-plan usage limits (Infinity = unlimited). `free` = no active entitlement.
// Mirrors the web plan matrix — confirm exact numbers with the client before
// launch; changing them here changes enforcement everywhere.
export const PLAN_LIMITS = {
  free: { streams: 1, teams: 5 },
  hobby: { streams: 2, teams: 5 },
  studio: { streams: Infinity, teams: 20 },
  pro: { streams: Infinity, teams: Infinity },
};

export function limitFor(plan, key) {
  // Billing parked → nothing is gated.
  if (!BILLING_ENABLED) return Infinity;
  const limits = PLAN_LIMITS[plan || 'free'] || PLAN_LIMITS.free;
  return limits[key] ?? Infinity;
}

export function planLabel(plan) {
  return plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : 'Free';
}

function countLabel(n, singular) {
  if (n === Infinity) return `Unlimited ${singular}s`;
  return `${n} ${singular}${n === 1 ? '' : 's'}`;
}

// What a tier gets you, shown on the paywall. Derived from PLAN_LIMITS so the
// copy can never drift from what's actually enforced, plus the fixed lines
// every paid tier includes.
export function planFeatures(tier) {
  const limits = PLAN_LIMITS[tier] || PLAN_LIMITS.free;
  return [
    countLabel(limits.streams, 'saved stream'),
    countLabel(limits.teams, 'saved team'),
    'Broadcast overlays burned into your stream',
    'Live scoring from your phone',
  ];
}

// What to do once RevenueCat's own paywall closes.
//
// PAYWALL_RESULT is a plain string enum; the values are duplicated here as
// literals so this stays importable in tests without the native paywall module.
//
// CANCELLED must NOT fall back. Dropping the user onto our screen every time
// they close RevenueCat's would make the paywall feel impossible to dismiss —
// which is the exact failure this whole screen was rebuilt to escape. Only
// "RevenueCat showed nothing" (NOT_PRESENTED / ERROR / an unknown result from a
// future SDK) earns the fallback.
export function paywallOutcome(result) {
  if (result === 'PURCHASED' || result === 'RESTORED') return 'bought';
  if (result === 'CANCELLED') return 'dismiss';
  return 'fallback';
}

// The tier a product belongs to when it doesn't name one. We sell a SINGLE paid
// plan, so a product that doesn't say otherwise is that plan — product ids are
// immutable in App Store Connect and are not going to be renamed to suit us.
export const DEFAULT_PAID_TIER = 'pro';

// A store product belongs to a tier when its identifier contains the tier key
// (recommended product ids: sc_hobby_monthly, sc_hobby_annual, sc_studio_monthly,
// sc_studio_annual, sc_pro_monthly, sc_pro_annual).
//
// Anything else falls back to DEFAULT_PAID_TIER rather than "no tier". Returning
// null here is what put a real product in the paywall's untiered bucket, where
// planFeatures() fell through to PLAN_LIMITS.free and sold "1 saved stream" for
// $79.99/year. A paid product must never be described with the free plan's limits.
export function tierForProductId(productId = '') {
  const id = productId.toLowerCase();
  if (id.includes('pro')) return 'pro';
  if (id.includes('studio')) return 'studio';
  if (id.includes('hobby')) return 'hobby';
  return DEFAULT_PAID_TIER;
}
