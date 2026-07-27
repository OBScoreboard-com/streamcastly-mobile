import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import Purchases, {LOG_LEVEL} from 'react-native-purchases';
import {useAuth} from '../auth/AuthContext';
import {billingApiKey, isBillingConfigured, ENTITLEMENT_TIERS} from './config';

const SubscriptionContext = createContext(null);

// Highest active entitlement's tier, or null on the free plan.
function planFromCustomerInfo(customerInfo) {
  const active = customerInfo?.entitlements?.active || {};
  for (const [id, tier] of Object.entries(ENTITLEMENT_TIERS)) {
    if (active[id]) return tier;
  }
  return null;
}

export function SubscriptionProvider({children}) {
  const {user} = useAuth();
  const configured = isBillingConfigured();
  const [customerInfo, setCustomerInfo] = useState(null);
  const [offerings, setOfferings] = useState(null);
  const [loading, setLoading] = useState(configured);
  const configuredRef = useRef(false);

  // One-time SDK configure + customer-info listener.
  useEffect(() => {
    if (!configured || configuredRef.current) return;
    configuredRef.current = true;
    if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.DEBUG);
    Purchases.configure({apiKey: billingApiKey(), appUserID: user?.id ?? null});
    const listener = info => setCustomerInfo(info);
    Purchases.addCustomerInfoUpdateListener(listener);
    (async () => {
      try {
        const [info, offs] = await Promise.all([
          Purchases.getCustomerInfo(),
          Purchases.getOfferings(),
        ]);
        setCustomerInfo(info);
        setOfferings(offs);
      } catch {
        // Offline / store unavailable — the paywall shows static prices.
      } finally {
        setLoading(false);
      }
    })();
    return () => Purchases.removeCustomerInfoUpdateListener(listener);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured]);

  // Keep the RevenueCat identity in lockstep with the Supabase session so
  // purchases follow the account across devices.
  useEffect(() => {
    if (!configured || !configuredRef.current) return;
    (async () => {
      try {
        if (user?.id) {
          const {customerInfo: info} = await Purchases.logIn(user.id);
          setCustomerInfo(info);
        } else {
          const anonymous = await Purchases.isAnonymous();
          if (!anonymous) {
            const info = await Purchases.logOut();
            setCustomerInfo(info);
          }
        }
      } catch {
        // Identity sync is best-effort; the listener recovers on next launch.
      }
    })();
  }, [configured, user?.id]);

  const refresh = useCallback(async () => {
    if (!configured) return;
    try {
      const [info, offs] = await Promise.all([
        Purchases.getCustomerInfo(),
        Purchases.getOfferings(),
      ]);
      setCustomerInfo(info);
      setOfferings(offs);
    } catch {}
  }, [configured]);

  const purchase = useCallback(async pkg => {
    const {customerInfo: info} = await Purchases.purchasePackage(pkg);
    setCustomerInfo(info);
    return info;
  }, []);

  const restore = useCallback(async () => {
    const info = await Purchases.restorePurchases();
    setCustomerInfo(info);
    return info;
  }, []);

  const value = useMemo(
    () => ({
      configured,
      loading,
      customerInfo,
      offerings,
      // Is there anything the user could actually buy? False when the store is
      // unreachable or no offering is configured in the RevenueCat dashboard.
      // Callers use it to avoid *automatically* pushing a paywall that has
      // nothing to sell; the screen itself still handles the empty case.
      hasPurchasablePlans: !!offerings?.current?.availablePackages?.length,
      plan: planFromCustomerInfo(customerInfo),
      purchase,
      restore,
      refresh,
    }),
    [configured, loading, customerInfo, offerings, purchase, restore, refresh],
  );

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription() {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used inside <SubscriptionProvider>');
  return ctx;
}
