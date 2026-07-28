# Onboarding → account → live stream handoff

**Date:** 2026-07-27
**Status:** implemented; the paywall half superseded 2026-07-28

> **Superseded in part.** The stream-creation handoff described here shipped as designed.
> The post-signup *paywall* did not survive: the free plan includes the one stream the funnel
> builds, so a new account is now walked straight into that stream's hub instead of being
> asked to subscribe. `consumePlanIntent()` / `planIntentHandled` / the synthetic `plan: 'pro'`
> marker are gone, replaced by `consumeFunnelHandoff()` / `funnelHandoffDone`. The paywall is
> now reached only from Settings and the plan-limit dialogs.

## Problem

The onboarding funnel promises "your scoreboard is already built". It writes nothing to
Supabase — only the answers to AsyncStorage (`pref:onboardingProfile`). The row is created
later, in exactly one place: `TemplatesScreen.load()`, and only when the account has **zero**
streams. That gate plus a global one-shot `seeded` flag produces seven defects:

| # | Defect |
|---|---|
| G1 | An existing account with any stream silently discards the whole funnel — the configured stream is never created. |
| G2 | `seeded` is a global boolean, not per-user: signing into a second account never seeds. |
| G3 | Create failures are swallowed and effectively never retried once the account has a stream. |
| G4 | Email-confirmation signups have no session, but `SignupForm` calls `onAuthed()` anyway — onboarding "succeeds" and dumps the user on Login with misleading copy. |
| G5 | `finish()` hardcodes `plan:'pro'` for everyone, so a returning user who tapped the header "Log in" pill gets a paywall pushed over Home. |
| G6 | `navigate('StreamDetail')` and `navigate('Paywall')` fire in the same tick; the paywall lands on a screen still animating. |
| G7 | "Skip questions" leaves the profile unpersonalized → no stream at all, but the paywall still opens over an empty Home. |

Going live itself is **not** plan-gated and must stay that way.

## Decisions

1. **Paywall:** after the user lands in their stream, and only when they created their account
   during this funnel *and* have no active entitlement. Always dismissible. Never blocks going live.
2. **Existing accounts:** always create the configured stream, regardless of how many streams the
   account already has. This one seed bypasses the free-plan stream cap — the user built it, they get it.
3. **Creation point:** the moment auth succeeds inside the funnel. Home keeps a retry as the
   fallback for the skip-signup / email-confirm / log-in-later / offline paths.

## Design

### `src/features/onboarding/profile.js` — sole owner of the handoff

Stored profile shape gains four fields:

```js
{
  ...answers,
  completed:         true,   // reached the end of the funnel (NOT set by the "Log in" pill)
  signedUpInFunnel:  true,   // the account was created during this run
  planIntentHandled: true,   // one-shot, unchanged
  streams: { [userId]: templateId },   // per-user ledger
}
```

API:

- `ensureOnboardingStream(userId) -> {template, created} | null`
  - `userId` is passed in, never resolved from `supabase` — `profile.js` must not import the
    Supabase client or jest can't unit-test it (`@supabase/supabase-js` is untransformed ESM).
  - Requires `completed` and a `userId`. No stream-count gate.
  - Idempotent per user: the ledger short-circuits a second create; an in-flight promise map
    short-circuits concurrent calls.
  - `createTemplate` failure → returns `null`, writes nothing, so the next entry point retries.
- `consumePlanIntent()` — keeps the one-shot contract, now also requires `signedUpInFunnel`.
- `loadOnboardingProfile()` — unchanged.

The personalization gate is replaced by `completed`. Finishing the funnel always yields a stream
(a skip-questions user gets the padel default board); bailing to Login yields none.

### `src/features/auth/AuthContext.js` + `SignupForm.js`

`signInGoogle()` and `signUpEmail()` return the authenticated user. `SignupForm` passes it up as
`onAuthed(user)` — required because `onAuthStateChange` has not updated the context yet at that
instant, so the onboarding screen would otherwise have no id to seed against.

`RegisterScreen` passes no `onAuthed`, so this is backward compatible.

### `src/features/onboarding/OnboardingScreen.js`

- Signup step `onAuthed(user)`: set `signedUpInFunnel`, persist, `await ensureOnboardingStream(user.id)`
  behind a "Saving your scoreboard…" state, then advance. A failure never blocks — advance anyway.
- Pass an explicit `onNeedsConfirmation` so the funnel stops treating a confirmation-pending
  signup as signed in. The success step branches its copy accordingly.
- The header **"Log in" pill stops calling `finish()`**. New `exitToLogin()`: persist answers, mark
  onboarding done, write **no** `completed` and **no** plan intent.
- `finish()` records the plan intent only when `signedUpInFunnel` is true.

Two traps in this screen:

- `persist()` must **merge** into the stored profile, never overwrite it, or a later write clobbers
  the stream ledger `profile.js` put there.
- The handoff flags live in their own `handoffRef`, not folded into `answersRef` — that one is
  reassigned from state on every render, so anything merged into it disappears on the next one.

### `src/features/templates/TemplatesScreen.js`

The handoff block runs once per mount, after the list loads:

```js
const res = await ensureOnboardingStream(user?.id);
if (res?.created) setTemplates(prev => [res.template, ...prev]);
setHandoffDone(true);
```

The stream is delivered **into the list**, not by navigating into it. See "First-run must not
auto-navigate" below.

The paywall then runs in its own effect, once the list has settled and four conditions hold:
the handoff is done, the entitlement check has finished loading, the user has no active plan, and
the store actually returned purchasable packages.

Going live is untouched: StreamDetail → StreamSetup → Stream, no plan gate.

### First-run must not auto-navigate (defect found in testing)

The first cut of this design auto-navigated into `StreamDetail` so the user "landed in their
stream". On iOS that produced a stuck first run, reported as: Home shows `All (1) / Drafts (1)`,
a camera permission prompt appears, and after allowing it the app hangs — while a relaunch is
perfectly fine.

Root cause: the handoff pushed two screens onto a brand-new account in quick succession.

1. `StreamDetailScreen`'s focus effect (`:94-107`) calls `ensureStreamPermissions()` then
   `startPreview()` — so auto-navigating there grabs the camera and fires first-run permission
   prompts on a screen the user never asked for.
2. The paywall was then pushed on top of that still-initialising screen. With the RevenueCat
   **test store** key and no offering configured, `RevenueCatUI.Paywall` renders nothing at all —
   including no close button — so there is no way out.

Both are one-shot, which is exactly why the second launch looked clean: the ledger entry exists
and `planIntentHandled` has been consumed.

Fixes:

- **No auto-navigation.** The stream is delivered into Home's list, where it is the newest row.
  The user taps it like any other stream. This also made the ledger's `opened` flag dead, so the
  ledger simplified to `streams: {[userId]: templateId}`.
- **`hasPurchasablePlans`** on `SubscriptionContext` — true only when
  `offerings.current.availablePackages` is non-empty. Used to avoid *automatically* pushing a
  paywall with nothing to sell.

### The paywall screen was the real trap (second defect)

After removing the auto-navigation, the same hang reproduced from a completely different entry
point: the "Stream limit reached" dialog's **View plans** button. Same destination, same hang —
which located the fault in `PaywallScreen` itself, not the handoff.

Root cause: `RevenueCatUI.Paywall` renders an **empty view — no content and no close button** —
when the current offering has no paywall template attached in the dashboard. `docs/revenuecat-setup.md`
§2.4 documented this ("the screen shows nothing to buy"), and with the Test Store key no template
exists at all. Every route into the screen was a dead end.

Fix: `PaywallScreen` no longer uses the remote paywall. It renders from
`offerings.current.availablePackages` with this app's own primitives:

- `ScreenHeader` with a back button — always present, so the screen is always dismissible.
- One card per tier, grouped by `tierForProductId`; unrecognised products render under "Other
  plans" rather than vanishing. Monthly/Annual toggle only when both package types exist.
- Feature bullets come from `planFeatures(tier)`, derived from `PLAN_LIMITS`, so the copy cannot
  promise more than the app enforces.
- Explicit states for unconfigured billing, loading, and an empty offering (with Retry).
- Purchase and restore still go through the SDK, so the entitlement listener updates limits
  everywhere.

`react-native-purchases-ui` remains installed but is no longer imported.

## Behaviour matrix

| Scenario | Before | After |
|---|---|---|
| New signup in the funnel | stream at Home, paywall over it | stream written at signup, waiting on Home, paywall over Home |
| Skipped signup → logs into an **existing** account with streams | **stream lost**, paywall over Home | stream created and listed on Home |
| Skipped signup → logs into an empty account | works | works |
| Email confirmation pending | dropped at Login, misleading copy | honest copy, stream created on first real sign-in |
| Returning user taps "Log in" on step 1 | junk plan intent → paywall in their face | no stream, no paywall |
| Skipped all questions | no stream, paywall over empty Home | default padel stream listed on Home |
| Offline during create | one shot, then lost | retried on every fresh app launch until it lands |
| Already subscribed | paywall anyway | no paywall |

## Testing

`__tests__/onboarding/profile.test.js` (existing AsyncStorage + mocked `templates/data` pattern):

- seeds for an account that already has streams
- no double-seed for the same user; a second userId gets its own stream
- retries after a `createTemplate` failure, leaving the ledger untouched
- plan intent only when `signedUpInFunnel`
- no seed when the user bailed to Login without completing

## Known limitation

`pref:onboardingProfile` is device-local, so running the funnel again on a second device creates a
second stream for that account. Not special-cased — a fresh funnel run with fresh answers
producing a fresh stream is the correct reading.
