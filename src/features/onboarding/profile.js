import AsyncStorage from '@react-native-async-storage/async-storage';
import {createTemplate} from '../templates/data';
import {SPORTS} from '../streaming/scoring';
import {createOverlayInstance} from '../../components/overlays/catalog';

// The onboarding funnel's answers, persisted by OnboardingScreen, plus the
// handoff bookkeeping that turns them into a real stream once an account
// exists. This module is the single owner of that handoff.
//
// Stored shape:
//   { ...answers,
//     completed,          reached the end of the funnel (the header "Log in"
//                         pill deliberately does NOT set this)
//     signedUpInFunnel,   the account was created during this run
//     planIntentHandled,  one-shot paywall handoff
//     streams: { [userId]: templateId } }
//
// `streams` is a per-user ledger, not a global flag: signing into a second
// account gets its own stream instead of silently inheriting the first one's
// "already seeded" state.
//
// NOTE: `userId` is always passed in by the caller. This module must not import
// the Supabase client — `@supabase/supabase-js` is untransformed ESM that jest
// can't load, and the handoff logic is worth unit-testing.
export const PROFILE_KEY = 'pref:onboardingProfile';

// Legacy mapping for profiles written before the funnel picked real boards:
// old overlay colourway → closest ACTIVE scoreboard in the catalog.
const OVERLAY_TO_SCOREBOARD = {
  whale: 'broadcast-pro-dark',
  radial: 'broadcast-pro-dark',
  velvet: 'broadcast-pro-violet',
  aqua: 'broadcast-pro-teal',
};

export async function loadOnboardingProfile() {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function saveOnboardingProfile(profile) {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

// The plan picked during onboarding's pricing step. Consumed once after
// sign-in: Home opens the real paywall so the choice becomes an actual
// purchase (returns the tier key, or null when there's nothing to hand off).
//
// Only funnel sign-UPS carry an intent. Someone who tapped the header "Log in"
// pill to reach an account they already had never asked for a plan, and must
// not be met by a paywall.
export async function consumePlanIntent() {
  const p = await loadOnboardingProfile();
  if (!p || !p.plan || !p.signedUpInFunnel || p.planIntentHandled) return null;
  try {
    await saveOnboardingProfile({...p, planIntentHandled: true});
  } catch {
    return null;
  }
  return p.plan;
}

// One in-flight promise per user so a screen focus racing the onboarding
// signup can't create the stream twice.
const inFlight = new Map();

/**
 * Materialise the stream the user configured in the funnel, for `userId`.
 *
 * Called twice by design: by OnboardingScreen the instant auth succeeds (so
 * "your scoreboard is saved" is literally true), and by Home as the fallback
 * for every other path into an account — skipped signup, email confirmation,
 * "Log in" instead of sign-up, or a create that failed while offline.
 *
 * Deliberately has NO stream-count gate: an account that already has streams
 * still gets the one the user just built. That means it also bypasses the
 * free-plan stream cap, which is the intent — the user configured it, they get it.
 *
 * The stream is delivered to Home's list, NOT by navigating into it: the stream
 * hub seizes the camera and prompts for permission on focus, which is a hostile
 * thing to do to someone who just finished signing up.
 *
 * Returns `{template, created}`, or null when there is nothing to do (no
 * profile, unfinished funnel, no user, or the create failed). A failure writes
 * nothing, so the next entry point retries.
 */
export function ensureOnboardingStream(userId) {
  if (!userId) return Promise.resolve(null);
  if (!inFlight.has(userId)) {
    const run = ensureOnce(userId).finally(() => inFlight.delete(userId));
    inFlight.set(userId, run);
  }
  return inFlight.get(userId);
}

async function ensureOnce(userId) {
  const p = await loadOnboardingProfile();
  // An unfinished funnel means the user bailed out to Login before building
  // anything — there is no configured stream to deliver.
  if (!p || !p.completed) return null;

  const existing = p.streams?.[userId];
  if (existing) return {template: {id: existing}, created: false};

  const sport = SPORTS[p.sport] ? p.sport : 'padel';
  const label = SPORTS[sport].label;
  const name = p.teamA && p.teamB ? `${p.teamA} vs ${p.teamB}` : `My first ${label} stream`;

  const scoreboardId =
    p.scoreboardId || OVERLAY_TO_SCOREBOARD[p.overlay] || SPORTS[sport].defaultScoreboardId;
  // Seed a first-class stream: a real overlay stack + scoring config, the same
  // shape the wizard writes — not just the legacy columns (which would rely on
  // data.js synthesising a stack on read).
  const board = createOverlayInstance(scoreboardId);

  let tpl;
  try {
    tpl = await createTemplate({
      name,
      description: `Built from your setup answers — ${label.toLowerCase()}, ready to go live.`,
      streamType: 'sports',
      sport,
      teamA: p.teamA || '',
      teamB: p.teamB || '',
      teamAColor: p.colorA || null,
      teamBColor: p.colorB || null,
      scoreboardId,
      overlays: board ? [board] : [],
      scoringConfig: {...SPORTS[sport].config, goldenPoint: false, setsToWin: 2},
      goldenPoint: false,
      setsToWin: 2,
    });
  } catch {
    // Offline, or the session isn't usable yet. Nothing is recorded, so the
    // next entry point (Home on this or a later launch) tries again.
    return null;
  }

  try {
    // Re-read: OnboardingScreen may have persisted newer answers while the
    // insert was in flight, and we must not clobber them with a stale copy.
    const latest = (await loadOnboardingProfile()) || p;
    await saveOnboardingProfile({
      ...latest,
      streams: {...(latest.streams || {}), [userId]: tpl.id},
    });
  } catch {
    // The row exists; losing the ledger write only risks a duplicate on the
    // next launch, which is better than losing the stream.
  }

  return {template: tpl, created: true};
}
