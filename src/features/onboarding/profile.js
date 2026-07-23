import AsyncStorage from '@react-native-async-storage/async-storage';
import {createTemplate} from '../templates/data';
import {SPORTS} from '../streaming/scoring';
import {createOverlayInstance} from '../../components/overlays/catalog';

// The onboarding funnel's answers, persisted by OnboardingScreen. Consumed
// once after sign-in to deliver on the funnel's promise ("your scoreboard is
// already built"): the user's first template arrives pre-personalized.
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

// The plan picked during onboarding's pricing step. Consumed once after
// sign-in: Home opens the real paywall so the choice becomes an actual
// purchase (returns the tier key, or null when there's nothing to hand off).
export async function consumePlanIntent() {
  const p = await loadOnboardingProfile();
  if (!p || !p.plan || p.planIntentHandled) return null;
  try {
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify({...p, planIntentHandled: true}));
  } catch {
    return null;
  }
  return p.plan;
}

let seedInFlight = null;

// Creates the user's first template from their onboarding answers. Runs at
// most once (a `seeded` flag is written back into the profile on success) and
// only when the user actually personalized something — a profile of untouched
// defaults doesn't warrant a surprise template. Returns the created template,
// or null when there is nothing to do. Never throws: a seeding failure just
// leaves the normal empty state.
export function maybeSeedFirstTemplate() {
  if (!seedInFlight) {
    seedInFlight = seedOnce().finally(() => {
      seedInFlight = null;
    });
  }
  return seedInFlight;
}

async function seedOnce() {
  const p = await loadOnboardingProfile();
  if (!p || p.seeded) return null;
  const personalized = p.sport || p.teamA || p.teamB || p.boardPicked || p.overlayPicked;
  if (!personalized) return null;

  const sport = SPORTS[p.sport] ? p.sport : 'padel';
  const label = SPORTS[sport].label;
  const name =
    p.teamA && p.teamB ? `${p.teamA} vs ${p.teamB}` : `My first ${label} stream`;

  const scoreboardId =
    p.scoreboardId || OVERLAY_TO_SCOREBOARD[p.overlay] || SPORTS[sport].defaultScoreboardId;
  // Seed a first-class stream: a real overlay stack + scoring config, the same
  // shape the wizard writes — not just the legacy columns (which would rely on
  // data.js synthesising a stack on read).
  const board = createOverlayInstance(scoreboardId);

  try {
    const tpl = await createTemplate({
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
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify({...p, seeded: true}));
    return tpl;
  } catch {
    return null;
  }
}
