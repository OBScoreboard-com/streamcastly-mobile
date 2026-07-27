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

1. Create a project, add both apps (iOS bundle id + Android package `com.streamcastly.app`).
2. **Entitlements**: create exactly `hobby`, `studio`, `pro`. Attach each tier's two
   products to its entitlement.
3. **Offerings**: the `default` offering should contain all six packages (use the standard
   `$rc_monthly` / `$rc_annual` package types per tier or custom packages).
4. **Paywall**: the app renders its OWN paywall (`PaywallScreen`) from the offering's
   `availablePackages`, using the app's design system. You do NOT need to design a paywall in
   RevenueCat → Paywalls; the offering and its products are all that matter.

   > This used to render the remote RevenueCatUI paywall. It was replaced because that
   > component renders an empty view — no content and **no close button** — when the current
   > offering has no paywall template attached, which left users stuck on a blank screen with
   > no way back. `react-native-purchases-ui` is still installed but no longer imported.

   Tier cards are grouped by `tierForProductId` (product id contains `hobby` / `studio` /
   `pro`); anything unrecognised still renders under "Other plans" rather than disappearing.
   The Monthly/Annual toggle appears only when the offering has both package types.
5. Copy the **public SDK keys** (Project settings → API keys) into
   `src/features/billing/config.js` (`REVENUECAT_APPLE_API_KEY`, `REVENUECAT_GOOGLE_API_KEY`).

## 2b. Webhook → Supabase (subscription state in the DB)

Migration `0011_subscriptions.sql` adds `subscriptions` (current state per user) and
`subscription_events` (append-only audit log, idempotent on RevenueCat's event id).
`supabase/functions/revenuecat-webhook` maintains them. Deploy:

```sh
supabase secrets set REVENUECAT_WEBHOOK_AUTH="<shared secret>"
supabase functions deploy revenuecat-webhook --no-verify-jwt   # --no-verify-jwt is required
```

RevenueCat → Integrations → Webhooks → + New:
- URL `https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook`
- Authorization header value: the same shared secret, verbatim
- Environment: Production & Sandbox (sandbox needed while testing) · All apps · All events
- Paywall events ON if you want impression/close/cancel telemetry in `subscription_events`

The app still gates by SDK entitlements; the DB is the server-side truth (support,
analytics, future server-enforced limits). Status values: trialing / active / cancelled
(auto-renew off, still entitled) / billing_issue / paused / expired.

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
