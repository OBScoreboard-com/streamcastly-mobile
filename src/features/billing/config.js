import { Platform } from 'react-native';

// RevenueCat configuration.
//
// Paste the PUBLIC SDK keys from RevenueCat → Project settings → API keys.
// (These are safe to ship in the app binary; they are not secret keys.)
// Until they are filled in, billing runs in "unconfigured" mode: the paywall
// explains itself, no SDK calls are made, and nothing is gated.
//
// ── TEST STORE KEYS ARE DEBUG-ONLY ─────────────────────────────────────────
// A `test_…` key is a RevenueCat Test Store key. The SDK **deliberately kills
// the app on launch** if one is used in a build that isn't debug:
//
//   "Wrong API Key — This app is using a test API key … The app will close now
//    to protect the security of test purchases."
//
// This cannot reproduce in Xcode or against Metro (those are __DEV__ builds).
// The first build that isn't is the TestFlight one, which is exactly how it
// shipped once and hard-crashed on launch for every tester.
//
// So the test key is gated behind __DEV__ and can never reach a release binary.
// Release builds use the production key below — and if it's blank, billing is
// simply unconfigured (see isBillingConfigured), which is inert, not fatal.
const APPLE_TEST_KEY = 'test_PivBEcGVDIINzdGdiygbBNidHaA';

// TODO: paste the real public SDK keys — RevenueCat → Project settings → API
// keys. Apple's starts `appl_`, Google's `goog_`. Without the Apple key,
// RELEASE/TestFlight builds ship with billing switched off entirely.
const APPLE_PROD_KEY = 'sk_FFGzvZcQbxRZqPdRCJfBEFSmDUTDF';
const GOOGLE_PROD_KEY = '';

export const REVENUECAT_APPLE_API_KEY = __DEV__ ? APPLE_TEST_KEY : APPLE_PROD_KEY;
export const REVENUECAT_GOOGLE_API_KEY = GOOGLE_PROD_KEY;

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
  // Gate on CONFIGURED, not merely enabled. If there is no usable API key on
  // this platform there is also no way to buy anything, so enforcing a limit
  // would wall the user in: "Stream limit reached → View plans" would land on a
  // paywall that says billing isn't connected and sells nothing. That is the
  // state Android has always been in (no goog_ key), and the state iOS release
  // builds are in until APPLE_PROD_KEY is filled in. Unconfigured → ungated.
  if (!isBillingConfigured()) return Infinity;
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
