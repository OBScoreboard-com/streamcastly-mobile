import React, {useMemo, useState} from 'react';
import {View, Text, ScrollView, TouchableOpacity, Linking, Platform} from 'react-native';
import Purchases from 'react-native-purchases';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  Button,
  CheckIcon,
  dialog,
} from '../../components/ui';
import {PLANS} from '../onboarding/content';
import {loadOnboardingProfile} from '../onboarding/profile';
import {useSubscription} from './SubscriptionContext';
import {tierForProductId} from './config';
import styles from './PaywallScreen.styles';

const TERMS_URL = 'https://obscoreboard.com/terms';
const PRIVACY_URL = 'https://obscoreboard.com/privacy';

// Store packages grouped by tier + billing period. Falls back to the static
// plan prices when offerings haven't loaded (offline / unconfigured).
function packagesByTier(offerings) {
  const map = {};
  const pkgs = offerings?.current?.availablePackages || [];
  for (const pkg of pkgs) {
    const id = pkg.product?.identifier || '';
    const tier = tierForProductId(id);
    if (!tier) continue;
    // Custom packages (3 tiers can't share one offering's standard $rc_* slots)
    // report packageType CUSTOM — fall back to the product id for the period.
    const period =
      pkg.packageType === 'ANNUAL' || /annual|yearly|year/i.test(id) ? 'annual' : 'monthly';
    map[tier] = {...map[tier], [period]: pkg};
  }
  return map;
}

export default function PaywallScreen({navigation}) {
  const {palette: t} = useTheme();
  const {configured, plan, offerings, purchase, restore, refresh} = useSubscription();
  const [billing, setBilling] = useState('monthly');
  const [recommended, setRecommended] = useState(null);
  const [busyTier, setBusyTier] = useState(null);
  const [restoring, setRestoring] = useState(false);

  // Carry the onboarding funnel's answers forward: preselect the billing
  // period they chose and badge the tier the funnel recommended.
  React.useEffect(() => {
    (async () => {
      const p = await loadOnboardingProfile();
      if (!p) return;
      if (p.billing === 'annual') setBilling('annual');
      setRecommended(p.plan || (p.frequency === 'exploring' ? 'hobby' : 'studio'));
    })();
  }, []);

  const tierPackages = useMemo(() => packagesByTier(offerings), [offerings]);

  const buy = async tier => {
    const pkg = tierPackages[tier]?.[billing];
    if (!pkg) {
      dialog.alert(
        'Not available yet',
        'This plan is not available on the store right now. Please try again later.',
      );
      return;
    }
    setBusyTier(tier);
    try {
      await purchase(pkg);
      dialog.alert('Subscribed', 'You are all set — enjoy Stream Castly!');
      navigation.goBack();
    } catch (e) {
      if (!e?.userCancelled) {
        dialog.alert('Purchase failed', e?.message || 'The purchase could not be completed.');
      }
    } finally {
      setBusyTier(null);
    }
  };

  const doRestore = async () => {
    setRestoring(true);
    try {
      const info = await restore();
      const active = Object.keys(info?.entitlements?.active || {});
      dialog.alert(
        'Restore complete',
        active.length ? 'Your subscription has been restored.' : 'No previous purchases were found.',
      );
    } catch (e) {
      dialog.alert('Restore failed', e?.message || 'Could not restore purchases.');
    } finally {
      setRestoring(false);
    }
  };

  const manage = async () => {
    try {
      if (Platform.OS === 'ios') await Purchases.showManageSubscriptions();
      else await Linking.openURL('https://play.google.com/store/account/subscriptions');
    } catch {}
  };

  return (
    <Screen backdrop>
      <ScreenHeader title="Subscription" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {!configured ? (
          <Card style={styles.card}>
            <Text style={[styles.notice, {color: t.textMuted}]}>
              Billing isn't connected yet. Add the RevenueCat API keys in
              src/features/billing/config.js to enable purchases (see docs/revenuecat-setup.md).
            </Text>
          </Card>
        ) : null}

        <View style={[styles.billToggle, {backgroundColor: t.surface, borderColor: t.border}]}>
          {['monthly', 'annual'].map(b => {
            const on = billing === b;
            return (
              <TouchableOpacity
                key={b}
                accessibilityRole="button"
                onPress={() => setBilling(b)}
                style={[styles.billBtn, on && {backgroundColor: t.accent}]}>
                <Text style={[styles.billText, {color: on ? t.accentOn : t.textSubtle}]}>
                  {b === 'monthly' ? 'Monthly' : 'Annual'}
                  {b === 'annual' ? (
                    <Text style={[styles.saveTag, {color: on ? t.accentOn : t.success}]}>
                      {'  SAVE 60%'}
                    </Text>
                  ) : null}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {PLANS.map(p => {
          const pkg = tierPackages[p.key]?.[billing];
          const fallback = billing === 'monthly' ? p.m : p.a;
          const priceLabel = pkg
            ? `${pkg.product.priceString}${billing === 'annual' ? ' /yr' : ' /mo'}`
            : `$${Number.isInteger(fallback) ? fallback : fallback.toFixed(2)} /mo`;
          const current = plan === p.key;
          const isRec = !current && recommended === p.key;
          return (
            <Card
              key={p.key}
              style={[
                styles.card,
                current && {borderColor: t.success, ...styles.currentCard},
                isRec && {borderColor: t.accent, ...styles.currentCard},
              ]}>
              <View style={styles.planHead}>
                <View style={styles.planTitleWrap}>
                  <View style={styles.planNameRow}>
                    <Text style={[styles.planName, {color: t.text}]}>{p.name}</Text>
                    {isRec ? (
                      <View style={[styles.recBadge, {backgroundColor: t.glowSoft}]}>
                        <Text style={[styles.recBadgeText, {color: t.accent}]}>RECOMMENDED</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.planDesc, {color: t.textSubtle}]}>{p.desc}</Text>
                </View>
                <Text style={[styles.planPrice, {color: t.text}]}>{priceLabel}</Text>
              </View>
              <View style={[styles.feats, {borderTopColor: t.hairline}]}>
                {p.feats.map(f => (
                  <View key={f} style={styles.featRow}>
                    <CheckIcon size={15} color={t.success} strokeWidth={2.5} />
                    <Text style={[styles.featText, {color: t.textMuted}]}>{f}</Text>
                  </View>
                ))}
              </View>
              {current ? (
                <Button variant="secondary" size="md" label="Manage subscription" onPress={manage} />
              ) : (
                <Button
                  variant="primary"
                  size="md"
                  label={`Choose ${p.name}`}
                  onPress={() => buy(p.key)}
                  loading={busyTier === p.key}
                  disabled={busyTier !== null}
                />
              )}
            </Card>
          );
        })}

        <Button
          variant="ghost"
          size="md"
          label="Restore purchases"
          onPress={doRestore}
          loading={restoring}
          style={styles.restoreBtn}
        />
        <Text style={[styles.fineprint, {color: t.textFaint}]}>
          Subscriptions renew automatically until cancelled and are charged to your{' '}
          {Platform.OS === 'ios' ? 'Apple' : 'Google'} account. Cancel any time in your store
          settings.
        </Text>
        <View style={styles.linksRow}>
          <TouchableOpacity onPress={() => Linking.openURL(TERMS_URL)} accessibilityRole="link">
            <Text style={[styles.link, {color: t.textSubtle}]}>Terms of Use</Text>
          </TouchableOpacity>
          <Text style={[styles.linkDot, {color: t.textFaint}]}>·</Text>
          <TouchableOpacity onPress={() => Linking.openURL(PRIVACY_URL)} accessibilityRole="link">
            <Text style={[styles.link, {color: t.textSubtle}]}>Privacy Policy</Text>
          </TouchableOpacity>
        </View>
        <Button variant="ghost" size="sm" label="Refresh plans" onPress={refresh} style={styles.refreshBtn} />
      </ScrollView>
    </Screen>
  );
}
