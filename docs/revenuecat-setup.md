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
4. **Paywall**: design one in RevenueCat → Paywalls and attach it to the **current** offering.
   That is the paywall users see — `PaywallScreen` presents it with
   `RevenueCatUI.presentPaywall()` and the app's own cards are only the fallback. Editing it
   in the dashboard changes the live paywall with no app release.

   > **Present it modally; never embed it.** `<RevenueCatUI.Paywall>` (the component) renders
   > an empty view — no content and **no close button** — when the offering has no paywall
   > template attached. That shipped once and left users stuck on a blank screen with no way
   > back, from every route in. `presentPaywall()` resolves to a `PAYWALL_RESULT` instead, so
   > "nothing was shown" is a value the app branches on (`paywallOutcome` in `config.js`), and
   > `displayCloseButton: true` guarantees an exit even from an empty paywall.

   **If no paywall is attached**, the app falls back to `PaywallScreen`'s own cards, built from
   the offering's `availablePackages` with the app's design system — so the flow still works,
   it just isn't dashboard-editable. Cards are grouped by `tierForProductId` (product id
   contains `hobby` / `studio` / `pro`; **anything else is treated as the default paid tier**,
   because product ids like `sc_yearly` name no tier and were otherwise described with the FREE
   plan's limits). The Monthly/Annual toggle appears only when both package types exist.
5. Copy the **public SDK keys** (Project settings → API keys) into
   `src/features/billing/config.js` — `APPLE_PROD_KEY` (starts `appl_`) and
   `GOOGLE_PROD_KEY` (starts `goog_`).

   > **A `test_…` key crashes every non-debug build.** Test Store keys are for the
   > RevenueCat simulated store; the SDK shows "Wrong API Key … The app will close
   > now to protect the security of test purchases" and **terminates the app on
   > launch** in anything that isn't `__DEV__`. It cannot reproduce in Xcode or
   > against Metro — TestFlight is the first build that isn't debug, and that is
   > exactly how it shipped once and crashed on launch for every tester.
   >
   > `APPLE_TEST_KEY` is therefore `__DEV__`-gated in `config.js` and can't reach a
   > release binary. Never put a `test_` value in the PROD constants;
   > `__tests__/billing/limits.test.js` fails if you do.

   **A blank production key is safe, not fatal.** `isBillingConfigured()` goes
   false, the SDK is never configured, the paywall explains itself, and
   `limitFor()` gates nothing — so a release build with no key sells nothing but
   also walls nobody in. That is the state of Android today (no `goog_` key).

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
