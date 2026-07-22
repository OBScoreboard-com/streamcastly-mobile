import {
  BILLING_ENABLED,
  PLAN_LIMITS,
  limitFor,
  planLabel,
  tierForProductId,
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
    expect(tierForProductId('unrelated')).toBeNull();
  });
});
