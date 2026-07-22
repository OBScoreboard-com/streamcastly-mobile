import { Platform } from 'react-native';

// RevenueCat configuration.
//
// Paste the PUBLIC SDK keys from RevenueCat → Project settings → API keys.
// (These are safe to ship in the app binary; they are not secret keys.)
// Until both are filled in, billing runs in "unconfigured" mode: the paywall
// explains itself and no SDK calls are made, so the app works normally.
export const REVENUECAT_APPLE_API_KEY = 'test_VQkmrQRjjxBneIDgzomBgwJewiP';
export const REVENUECAT_GOOGLE_API_KEY = '';

// ── MASTER SWITCH ──────────────────────────────────────────────────────────
// Billing is PARKED until the App Store / Play / RevenueCat setup is finished.
// While false: the SDK is never configured, the Settings entry is hidden, plan
// limits don't apply (everything is unlimited), and the onboarding plan intent
// never opens the paywall. Flip to true (with real appl_/goog_ keys above) to
// switch the whole subscription feature back on — no other edits needed.
export const BILLING_ENABLED = false;

export function billingApiKey() {
  return Platform.OS === 'ios' ? REVENUECAT_APPLE_API_KEY : REVENUECAT_GOOGLE_API_KEY;
}

export function isBillingConfigured() {
  return BILLING_ENABLED && billingApiKey().length > 0;
}

// Entitlement identifiers — create these EXACTLY in the RevenueCat dashboard
// (Entitlements tab) and attach the matching products to each. Highest tier
// wins when several are active.
export const ENTITLEMENTS = ['pro', 'studio', 'hobby'];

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

// A store product belongs to a tier when its identifier contains the tier key
// (recommended product ids: sc_hobby_monthly, sc_hobby_annual, sc_studio_monthly,
// sc_studio_annual, sc_pro_monthly, sc_pro_annual).
export function tierForProductId(productId = '') {
  const id = productId.toLowerCase();
  if (id.includes('pro')) return 'pro';
  if (id.includes('studio')) return 'studio';
  if (id.includes('hobby')) return 'hobby';
  return null;
}
