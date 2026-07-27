# Supabase auth email — the "too many sign-ups" error

## Symptom

Signing up with email + password fails with *"Too many sign-ups in a short time"*
(`over_email_send_rate_limit`, HTTP 429) even when you have not signed up again — and it keeps
failing for a while afterwards.

## Cause

It is not a per-user limit and the app is not double-submitting (`SignupForm.handleCreate` is
guarded by `busy`, and there is exactly one `supabase.auth.signUp` call site in the codebase).

Supabase's **built-in email service** has a **project-wide hourly cap** on outbound auth emails —
a handful per hour for the whole project, shared across every device, simulator and tester. With
*Confirm email* ON, every signup attempt sends one. A few test accounts exhaust it, and the error
persists for the rest of the hour no matter what you do.

Retrying the same address makes it worse: `signUp` on an existing-but-unconfirmed address
*re-sends* the confirmation, burning another send.

Supabase explicitly documents the built-in sender as unsuitable for production.

## Fix

### 1. Custom SMTP (the real fix — required before release)

Dashboard → **Project Settings → Authentication → SMTP Settings** → enable custom SMTP and point
it at a real sender: Resend, Postmark, SendGrid, Mailgun or SES. Set the sender address to a
domain you control and have verified (SPF/DKIM), or the mail lands in spam.

Then raise the cap: Dashboard → **Authentication → Rate Limits → "Rate limit for sending emails"**.
It stays pinned low while the built-in sender is in use; custom SMTP is what unlocks it.

### 2. Turn off email confirmation while developing

Dashboard → **Authentication → Providers → Email → Confirm email: OFF**.

`signUp` then returns a session immediately: no email is sent, nothing is rate-limited, and the
app's confirmation-pending branch never runs. Testers land straight in the app.

This also removes the awkward path where a signup "succeeds" but leaves no session — see
`AuthContext.signUpEmail`, which returns `{needsConfirmation, user}` precisely so the funnel can
tell the difference.

Turn it back **on** before release, once custom SMTP is configured.

### 3. Use Google sign-in while blocked

Google sign-in sends no email and is unaffected by this limit — a usable workaround for testers
mid-outage. The app's error copy points at it.

## Related rate limit

`over_request_rate_limit` is a *different*, per-IP limit on auth requests
(~30 per 5 minutes by default) and clears in minutes. `friendlyAuthError` in
`src/features/auth/SignupForm.js` distinguishes the two, because the user actions that resolve
them differ.
