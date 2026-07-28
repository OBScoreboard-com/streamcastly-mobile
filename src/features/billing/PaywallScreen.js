import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {View, Text, ScrollView, ActivityIndicator, InteractionManager} from 'react-native';
import RevenueCatUI from 'react-native-purchases-ui';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  Button,
  Chip,
  ChipRow,
  SectionLabel,
  CheckIcon,
  dialog,
} from '../../components/ui';
import {useSubscription} from './SubscriptionContext';
import {planLabel, planFeatures, tierForProductId, paywallOutcome} from './config';
import styles from './PaywallScreen.styles';

// Subscription paywall. RevenueCat's dashboard-designed paywall is the real
// one; this screen presents it and exists as the fallback for when it can't be
// shown. Edit the paywall in the RevenueCat dashboard, not here.
//
// Presented MODALLY (`presentPaywall`), never via the embedded
// `<RevenueCatUI.Paywall>` component. That distinction is the whole design:
//
//   - The embedded component renders an empty view — no content, NO CLOSE
//     BUTTON — when the current offering has no paywall template attached. It
//     trapped users on a blank screen with no way back, from every route in.
//   - `presentPaywall` resolves to a PAYWALL_RESULT, so "RevenueCat showed
//     nothing" is a value we can branch on instead of a dead end, and
//     `displayCloseButton` guarantees a way out even in the worst case.
//
// So: try RevenueCat's paywall; if it doesn't present, render our own from
// `offerings.current.availablePackages` using this app's primitives. The
// fallback is always dismissible and always renders something.
//
// Purchases go through the SDK on both paths, so the entitlement listener in
// SubscriptionContext updates plan limits everywhere the moment one lands.

// Highest tier last — cards render cheapest-first.
const TIER_ORDER = ['hobby', 'studio', 'pro'];

function periodOf(pkg) {
  const type = pkg?.packageType;
  if (type === 'ANNUAL') return 'annual';
  if (type === 'MONTHLY') return 'monthly';
  return 'other';
}

export default function PaywallScreen({navigation}) {
  const {palette: t} = useTheme();
  const {configured, loading, offerings, plan, purchase, restore, refresh} = useSubscription();

  const [busyId, setBusyId] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [period, setPeriod] = useState('annual');

  // 'remote' — RevenueCat's paywall is up (or about to be); render nothing but a
  // spinner underneath it. 'own' — render this screen's cards. Unconfigured
  // billing has nothing to present, so it starts on 'own' and shows the notice.
  const [mode, setMode] = useState(configured ? 'remote' : 'own');
  const presentedRef = useRef(false);

  useEffect(() => {
    if (!configured || presentedRef.current) return;
    presentedRef.current = true;
    // Wait for the push transition to finish before presenting. Handing a native
    // view controller to UIKit mid-transition orphans it the same way a still-
    // mounted dialog does — the paywall shows, then the app stops taking touches.
    // No cleanup on purpose: cancelling this task on a re-run would leave the
    // screen on its spinner forever, since presentedRef blocks a second attempt.
    InteractionManager.runAfterInteractions(async () => {
      let outcome;
      try {
        // displayCloseButton is what makes this safe to present blind: even an
        // unconfigured or empty paywall can be dismissed by the user.
        const result = await RevenueCatUI.presentPaywall({displayCloseButton: true});
        outcome = paywallOutcome(result);
      } catch {
        // Paywalls unsupported (iOS < 15), module not linked, or the native
        // presentation threw — our own screen handles it from here.
        outcome = 'fallback';
      }
      if (outcome === 'fallback') {
        setMode('own');
        return;
      }
      // Bought: refresh before popping so the screen we return to already sees
      // the new entitlement (the listener would also catch it, just later).
      if (outcome === 'bought') await refresh();
      navigation.goBack();
    });
  }, [configured, refresh, navigation]);

  const packages = useMemo(
    () => offerings?.current?.availablePackages ?? [],
    [offerings],
  );

  // Group by tier so each tier renders one card for the selected period.
  // tierForProductId falls back to the default paid tier, so the untiered
  // bucket below is a safety net that shouldn't fire — it exists so a package
  // is never silently dropped, NOT as a normal path. Anything landing there
  // renders the store's own product title and free-plan bullets, which was the
  // bug that made a $79.99/year card promise "1 saved stream".
  const {groups, periods} = useMemo(() => {
    const byTier = new Map();
    const seen = new Set();
    for (const pkg of packages) {
      const tier = tierForProductId(pkg?.product?.identifier || '');
      const key = tier || 'other';
      if (!byTier.has(key)) byTier.set(key, []);
      byTier.get(key).push(pkg);
      seen.add(periodOf(pkg));
    }
    const ordered = [...TIER_ORDER, 'other']
      .filter(key => byTier.has(key))
      .map(key => ({tier: key === 'other' ? null : key, pkgs: byTier.get(key)}));
    return {groups: ordered, periods: seen};
  }, [packages]);

  const showPeriodToggle = periods.has('monthly') && periods.has('annual');

  // The package to show for a tier: the selected period, else whatever it has.
  const pickPackage = useCallback(
    pkgs => pkgs.find(p => periodOf(p) === period) || pkgs[0],
    [period],
  );

  const buy = useCallback(
    async pkg => {
      setBusyId(pkg.identifier);
      try {
        await purchase(pkg);
        dialog.alert("You're all set", 'Your subscription is active.');
        navigation.goBack();
      } catch (e) {
        // Backing out of the store sheet is not an error worth reporting.
        if (!e?.userCancelled) {
          dialog.alert('Purchase failed', e?.message || 'The purchase could not be completed.');
        }
      } finally {
        setBusyId(null);
      }
    },
    [purchase, navigation],
  );

  const doRestore = useCallback(async () => {
    setRestoring(true);
    try {
      const info = await restore();
      const active = Object.keys(info?.entitlements?.active || {}).length > 0;
      if (active) {
        dialog.alert('Purchases restored', 'Your subscription is active again.');
        navigation.goBack();
      } else {
        dialog.alert('Nothing to restore', 'No previous purchases were found for this account.');
      }
    } catch (e) {
      dialog.alert('Restore failed', e?.message || 'Could not reach the store.');
    } finally {
      setRestoring(false);
    }
  }, [restore, navigation]);

  const header = <ScreenHeader title="Plans" onBack={() => navigation.goBack()} />;

  // RevenueCat's paywall is covering this screen. Keep the header so a failed
  // presentation that somehow resolves nothing still leaves a way back.
  if (mode === 'remote') {
    return (
      <Screen backdrop>
        {header}
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      </Screen>
    );
  }

  if (!configured) {
    return (
      <Screen backdrop>
        {header}
        <Card style={styles.card}>
          <Text style={[styles.notice, {color: t.textMuted}]}>
            Billing isn't connected yet. Add the RevenueCat API keys in
            src/features/billing/config.js to enable purchases (see docs/revenuecat-setup.md).
          </Text>
        </Card>
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen backdrop>
        {header}
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      </Screen>
    );
  }

  if (!groups.length) {
    return (
      <Screen backdrop>
        {header}
        <Card style={styles.card}>
          <Text style={[styles.notice, {color: t.textMuted}]}>
            Plans aren't available right now — the store didn't return any products. Check your
            connection and try again, or make sure an offering is configured in RevenueCat.
          </Text>
          <Button
            variant="secondary"
            size="md"
            label="Try again"
            onPress={refresh}
            style={styles.retry}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen backdrop>
      {header}
      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        <Text style={[styles.lead, {color: t.textMuted}]}>
          {plan
            ? `You're on the ${planLabel(plan)} plan. Change it any time below.`
            : 'Unlock more streams and teams. Cancel any time in your store account.'}
        </Text>

        {showPeriodToggle ? (
          <ChipRow style={styles.periods}>
            <Chip
              label="Monthly"
              active={period === 'monthly'}
              onPress={() => setPeriod('monthly')}
            />
            <Chip label="Annual" active={period === 'annual'} onPress={() => setPeriod('annual')} />
          </ChipRow>
        ) : null}

        {groups.map(({tier, pkgs}) => {
          const pkg = pickPackage(pkgs);
          if (!pkg) return null;
          const current = tier && plan === tier;
          return (
            <Card key={tier || 'other'} style={styles.planCard}>
              <View style={styles.planTop}>
                <View style={styles.planText}>
                  <Text style={[styles.planName, {color: t.text}]}>
                    {tier ? planLabel(tier) : pkg.product?.title || 'Plan'}
                  </Text>
                  <Text style={[styles.planPrice, {color: t.textMuted}]}>
                    {pkg.product?.priceString}
                    {periodOf(pkg) === 'annual'
                      ? ' / year'
                      : periodOf(pkg) === 'monthly'
                      ? ' / month'
                      : ''}
                  </Text>
                </View>
                {current ? (
                  <View style={[styles.currentPill, {backgroundColor: t.glowSoft}]}>
                    <Text style={[styles.currentText, {color: t.accent}]}>CURRENT</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.features}>
                {planFeatures(tier).map(f => (
                  <View key={f} style={styles.featureRow}>
                    <CheckIcon size={16} color={t.success} strokeWidth={2.5} />
                    <Text style={[styles.featureText, {color: t.textMuted}]}>{f}</Text>
                  </View>
                ))}
              </View>

              <Button
                variant={current ? 'secondary' : 'primary'}
                size="lg"
                label={current ? 'Your current plan' : `Choose ${tier ? planLabel(tier) : 'plan'}`}
                disabled={current || !!busyId}
                loading={busyId === pkg.identifier}
                onPress={() => buy(pkg)}
                style={styles.buy}
              />
            </Card>
          );
        })}

        <SectionLabel tone="sub">Already subscribed?</SectionLabel>
        <Button
          variant="ghost"
          size="md"
          label="Restore purchases"
          loading={restoring}
          onPress={doRestore}
        />
        <Text style={[styles.legal, {color: t.textFaint}]}>
          Subscriptions renew automatically until cancelled. Manage or cancel any time in your
          {' '}store account settings.
        </Text>
      </ScrollView>
    </Screen>
  );
}
