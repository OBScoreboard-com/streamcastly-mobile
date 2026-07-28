import {
  BILLING_ENABLED,
  PLAN_LIMITS,
  limitFor,
  planLabel,
  planFeatures,
  tierForProductId,
  DEFAULT_PAID_TIER,
  paywallOutcome,
  isBillingConfigured,
} from '../../src/features/billing/config';

// Billing is currently PARKED (BILLING_ENABLED=false) until the store setup is
// done. These tests pin both the parked behaviour and the limits matrix that
// takes effect when it's switched back on.
describe('billing kill switch', () => {
  test('while parked, nothing is gated and the SDK stays unconfigured', () => {
    if (BILLING_ENABLED) return; // matrix assertions below cover the live case
    expect(limitFor(null, 'streams')).toBe(Infinity);
    expect(limitFor('hobby', 'teams')).toBe(Infinity);
    expect(isBillingConfigured()).toBe(false);
  });
});

describe('plan limits matrix (applies once billing is enabled)', () => {
  test('free plan gets the smallest limits', () => {
    expect(PLAN_LIMITS.free).toEqual({streams: 1, teams: 5});
  });

  test('tiers scale up to unlimited', () => {
    expect(PLAN_LIMITS.hobby.streams).toBe(2);
    expect(PLAN_LIMITS.studio.streams).toBe(Infinity);
    expect(PLAN_LIMITS.studio.teams).toBe(20);
    expect(PLAN_LIMITS.pro.teams).toBe(Infinity);
  });

  test('every tier defines both gated resources', () => {
    for (const tier of ['free', 'hobby', 'studio', 'pro']) {
      expect(PLAN_LIMITS[tier]).toHaveProperty('streams');
      expect(PLAN_LIMITS[tier]).toHaveProperty('teams');
    }
  });
});

describe('plan helpers', () => {
  test('planLabel renders user-facing names', () => {
    expect(planLabel(null)).toBe('Free');
    expect(planLabel('studio')).toBe('Studio');
  });

  test('product ids map to tiers by substring', () => {
    expect(tierForProductId('sc_studio_annual')).toBe('studio');
    expect(tierForProductId('sc_pro_monthly')).toBe('pro');
    expect(tierForProductId('sc_hobby_annual')).toBe('hobby');
  });

  // Regression: the live products are named "Monthly"/"Yearly" and encode no
  // tier. Returning null put them in the paywall's untiered bucket, which
  // described a $79.99/year plan with the FREE limits ("1 saved stream").
  test('a product that names no tier is the paid plan, never untiered', () => {
    expect(tierForProductId('sc_yearly')).toBe(DEFAULT_PAID_TIER);
    expect(tierForProductId('')).toBe(DEFAULT_PAID_TIER);
    expect(tierForProductId(undefined)).toBe(DEFAULT_PAID_TIER);
  });

  test('the default paid tier is never the free plan', () => {
    expect(planFeatures(DEFAULT_PAID_TIER)).not.toEqual(planFeatures(null));
  });
});

// PaywallScreen presents RevenueCat's own paywall and uses this to decide what
// happens when it closes. Getting CANCELLED wrong is the difference between a
// dismissible paywall and one that reappears every time you close it.
describe('paywallOutcome (RevenueCat paywall result)', () => {
  test('a purchase or restore is "bought", so limits refresh before popping', () => {
    expect(paywallOutcome('PURCHASED')).toBe('bought');
    expect(paywallOutcome('RESTORED')).toBe('bought');
  });

  test('closing RevenueCat\'s paywall dismisses — it does NOT fall back to ours', () => {
    expect(paywallOutcome('CANCELLED')).toBe('dismiss');
  });

  test('"RevenueCat showed nothing" falls back to our own screen', () => {
    expect(paywallOutcome('NOT_PRESENTED')).toBe('fallback');
    expect(paywallOutcome('ERROR')).toBe('fallback');
  });

  test('an unknown result from a future SDK falls back rather than dead-ending', () => {
    expect(paywallOutcome('SOMETHING_NEW')).toBe('fallback');
    expect(paywallOutcome(undefined)).toBe('fallback');
  });
});

// The paywall builds its bullet lists from these, so they must stay in step
// with PLAN_LIMITS — the copy can't promise more than the app enforces.
describe('planFeatures (paywall copy)', () => {
  test('counts are pluralised and finite limits are stated exactly', () => {
    expect(planFeatures('hobby')).toEqual(
      expect.arrayContaining(['2 saved streams', '5 saved teams']),
    );
  });

  test('Infinity renders as "Unlimited", never as a number', () => {
    const pro = planFeatures('pro');
    expect(pro).toEqual(expect.arrayContaining(['Unlimited saved streams', 'Unlimited saved teams']));
    expect(pro.join(' ')).not.toMatch(/Infinity|null|undefined/);
  });

  test('an unknown tier falls back to the free limits instead of crashing', () => {
    expect(planFeatures(null)).toEqual(expect.arrayContaining(['1 saved stream', '5 saved teams']));
  });
});
