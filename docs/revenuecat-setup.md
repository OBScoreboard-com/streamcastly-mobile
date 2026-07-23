> Related: account deletion (App Store Guideline 5.1.1(v)) is implemented via the
> `delete-account` Edge Function — deploy it with `supabase functions deploy
> delete-account`. Deleting the account does NOT cancel store subscriptions; the
> paywall and the delete sheet both tell users to cancel in their store.

# RevenueCat setup

The app code is fully wired (`src/features/billing/`); purchases activate the moment the
public SDK keys are pasted into `src/features/billing/config.js`. Until then billing runs in
"unconfigured" mode — the paywall explains itself and no SDK calls are made.

## 1. Stores

**App Store Connect** → Features → In-App Purchases → create 6 auto-renewable subscriptions
in one subscription group ("Stream Castly"):

| Product ID | Tier | Period |
|---|---|---|
| `sc_hobby_monthly` / `sc_hobby_annual` | Hobby | 1 mo / 1 yr |
| `sc_studio_monthly` / `sc_studio_annual` | Studio | 1 mo / 1 yr |
| `sc_pro_monthly` / `sc_pro_annual` | Professional | 1 mo / 1 yr |

**Google Play Console** → Monetize → Subscriptions: same 3 subscriptions, each with a
`monthly` and `annual` base plan (product ids as above).

The tier is matched by substring (`hobby` / `studio` / `pro` in the product id — see
`tierForProductId` in `config.js`), so any id containing the tier name works.

## 2. RevenueCat dashboard

1. Create a project, add both apps (iOS bundle id + Android package `com.padelscoreboard`).
2. **Entitlements**: create exactly `hobby`, `studio`, `pro`. Attach each tier's two
   products to its entitlement.
3. **Offerings**: the `default` offering should contain all six packages (use the standard
   `$rc_monthly` / `$rc_annual` package types per tier or custom packages — the app groups
   by product id + package type, so either works).
4. Copy the **public SDK keys** (Project settings → API keys) into
   `src/features/billing/config.js` (`REVENUECAT_APPLE_API_KEY`, `REVENUECAT_GOOGLE_API_KEY`).

## 3. App identity

`SubscriptionContext` calls `Purchases.logIn(supabaseUserId)` on sign-in and `logOut()` on
sign-out, so subscriptions follow the account across devices and RevenueCat customer ids
match Supabase user ids (useful for server-side gating later via RevenueCat webhooks →
Supabase).

## 4. Testing

- iOS: sandbox tester account (App Store Connect → Users and Access → Sandbox), run on a
  device/simulator, purchases use the sandbox automatically in debug builds. StoreKit
  config files also work.
- Android: upload an internal-testing build (billing must be a signed build), add license
  testers in Play Console.
- The paywall's "Restore purchases" covers Apple's review requirement; Terms/Privacy links
  point at obscoreboard.com — update `TERMS_URL`/`PRIVACY_URL` in `PaywallScreen.js` if the
  real URLs differ.

## 5. Native install

`npm i react-native-purchases` is done (autolinked). After pulling: `cd ios && bundle exec
pod install`. No manifest changes needed — the SDK adds `com.android.vending.BILLING`
itself.
