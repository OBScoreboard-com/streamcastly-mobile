import React from 'react';
import {View, Text} from 'react-native';
import RevenueCatUI from 'react-native-purchases-ui';
import {useTheme} from '../../theme/ThemeContext';
import {Screen, ScreenHeader, Card} from '../../components/ui';
import {useSubscription} from './SubscriptionContext';
import styles from './PaywallScreen.styles';

// Subscription paywall — renders the paywall designed in the RevenueCat
// dashboard (Paywalls tab), so pricing/design changes ship remotely without an
// app update. Purchase, restore and the close button are all handled by the
// RevenueCat UI; we only react to the outcomes. The SDK listener in
// SubscriptionContext picks up the new entitlement, so plan limits update
// everywhere the moment a purchase lands.
export default function PaywallScreen({navigation}) {
  const {palette: t} = useTheme();
  const {configured, refresh} = useSubscription();

  if (!configured) {
    return (
      <Screen backdrop>
        <ScreenHeader title="Subscription" onBack={() => navigation.goBack()} />
        <Card style={styles.card}>
          <Text style={[styles.notice, {color: t.textMuted}]}>
            Billing isn't connected yet. Add the RevenueCat API keys in
            src/features/billing/config.js to enable purchases (see docs/revenuecat-setup.md).
          </Text>
        </Card>
      </Screen>
    );
  }

  const done = () => {
    refresh();
    navigation.goBack();
  };

  return (
    <View style={styles.paywallFill}>
      <RevenueCatUI.Paywall
        style={styles.paywallFill}
        options={{displayCloseButton: true}}
        onPurchaseCompleted={done}
        onRestoreCompleted={done}
        onDismiss={() => navigation.goBack()}
      />
    </View>
  );
}
