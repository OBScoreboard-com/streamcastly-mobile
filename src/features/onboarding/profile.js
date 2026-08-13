import AsyncStorage from '@react-native-async-storage/async-storage';
import {createTemplate} from '../templates/data';
import {SPORTS} from '../streaming/scoring';
import {createOverlayInstance} from '../../components/overlays/catalog';
import {defaultScoringFor} from './studioStack';
import {resolutionByLabel} from '../streaming/qualityOptions';
import {videoDimensions} from '../streaming/orientation';

// The onboarding funnel's answers, persisted by OnboardingScreen, plus the
// handoff bookkeeping that turns them into a real stream once an account
// exists. This module is the single owner of that handoff.
//
// Stored shape:
//   { ...answers,
//     completed,          reached the end of the funnel (the header "Log in"
//                         pill deliberately does NOT set this)
//     signedUpInFunnel,   the account was created during this run
//     funnelHandoffDone,  one-shot "we've already walked them into their stream"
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
//
// These four keys are the web's own board names, so now that the library ships
// the ported web boards each one maps onto its namesake instead of onto an
// approximate Broadcast board.
const OVERLAY_TO_SCOREBOARD = {
  whale: 'tennis-blue', // Blue Whale
  radial: 'tennis-radial-blue', // Radial Skyfall
  velvet: 'tennis-purple', // Velvet Grid
  aqua: 'aqua-slate', // Aqua Slate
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

// One-shot: does this account still owe its owner the walk into the stream they
// just built? True exactly once, for an account created INSIDE the funnel.
//
// Someone who tapped the header "Log in" pill to reach an account they already
// had built nothing here, so they get their normal Home and no push.
//
// There is deliberately no plan/paywall in this handoff: the free plan includes
// one stream, which is precisely the stream the funnel just made, so a brand-new
// user can go live without being sold anything. The upsell lives on the limit
// they actually hit later (a second stream, a sixth team) and in Settings.
export async function consumeFunnelHandoff() {
  const p = await loadOnboardingProfile();
  if (!p || !p.signedUpInFunnel || p.funnelHandoffDone) return false;
  try {
    await saveOnboardingProfile({...p, funnelHandoffDone: true});
  } catch {
    return false;
  }
  return true;
}

// A NEW run of the funnel is starting (Login → "Create one"), so the previous
// run's verdict no longer describes anything: its answers are about to be
// overwritten step by step, and leaving `completed` set would let a run the
// user abandons halfway seed a stream out of half-filled answers. Clearing the
// one-shot handoff too is what lets the account created by THIS run be walked
// into its stream — the flag is only ever set, never unset, by consume.
//
// The per-user `streams` ledger deliberately survives: it maps accounts to
// streams already delivered, which a new run says nothing about.
export async function resetFunnelRun() {
  const p = await loadOnboardingProfile();
  if (!p) return;
  try {
    await saveOnboardingProfile({
      ...p,
      completed: false,
      signedUpInFunnel: false,
      funnelHandoffDone: false,
    });
  } catch {}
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

  // COMMON streams (general live graphics — the funnel's stream-type step)
  // have no sport, no players and no scoring; everything else is a sports
  // match, the funnel's historical default.
  const isCommon = p.streamType === 'common';
  const sport = SPORTS[p.sport] ? p.sport : 'padel';
  const label = SPORTS[sport].label;
  const name =
    (p.streamName || '').trim() ||
    (isCommon
      ? 'My first live stream'
      : p.teamA && p.teamB
        ? `${p.teamA} vs ${p.teamB}`
        : `My first ${label} stream`);
  const description =
    (p.streamDescription || '').trim() ||
    (isCommon
      ? 'Built from your setup — ready to go live.'
      : `Built from your setup answers — ${label.toLowerCase()}, ready to go live.`);

  // Quality: the funnel's choices, else the same defaults the app starts with.
  const dims = videoDimensions(
    resolutionByLabel(p.resolution || '720p'),
    p.orientation || 'landscape',
  );

  const fallbackBoardId =
    p.scoreboardId || OVERLAY_TO_SCOREBOARD[p.overlay] || SPORTS[sport].defaultScoreboardId;

  // The full overlay STACK the funnel's studio built, verbatim. Older or
  // studio-less profiles fall back to synthesising a one-board stack, so the
  // stream is first-class either way (not just legacy columns that rely on
  // data.js back-filling a stack on read).
  // Common streams keep whatever stack was built — an EMPTY stack is a valid
  // clean feed, never back-filled with a scoreboard.
  const overlays = isCommon
    ? Array.isArray(p.overlays)
      ? p.overlays
      : []
    : Array.isArray(p.overlays) && p.overlays.length
      ? p.overlays
      : (() => {
          const board = createOverlayInstance(fallbackBoardId);
          return board ? [board] : [];
        })();

  // The funnel's scoring step, or the sport's engine defaults. Never append
  // tennis keys across the board — rally engines take pointsToWin/gamesToWin,
  // and goldenPoint/setsToWin are tennis-style-only.
  const scoringConfig = isCommon
    ? {}
    : p.scoringConfig && typeof p.scoringConfig === 'object'
      ? p.scoringConfig
      : defaultScoringFor(sport);

  // Legacy-column mirrors, same rule as the stream hub's buildPatch.
  const primaryBoardId =
    overlays.find(o => o.category === 'scoreboard')?.catalogId ?? fallbackBoardId;

  let tpl;
  try {
    tpl = await createTemplate({
      name,
      description,
      streamType: isCommon ? 'common' : 'sports',
      commonConfig: {},
      sport,
      streamPlatform: p.streamPlatform || null,
      videoWidth: dims.width,
      videoHeight: dims.height,
      videoFps: p.fps || 30,
      videoBitrate: p.bitrate || 2500000,
      teamA: p.teamA || '',
      teamB: p.teamB || '',
      teamAColor: p.colorA || null,
      teamBColor: p.colorB || null,
      scoreboardId: primaryBoardId,
      overlays,
      scoringConfig,
      goldenPoint: scoringConfig.goldenPoint ?? false,
      setsToWin: scoringConfig.setsToWin ?? 2,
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
