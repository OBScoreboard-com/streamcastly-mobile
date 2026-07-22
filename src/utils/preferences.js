import AsyncStorage from '@react-native-async-storage/async-storage';

// Persisted user preferences — surfaced from the Settings screen and applied
// as initial state on StreamSetupScreen when no template prefill is present.
//
// All keys live under a single namespaced AsyncStorage prefix so the surface
// area for accidental collisions stays small.

const NS = 'pref:';

// First-launch gate flag ('1' once onboarding completes). Read/written by
// AppNavigator; kept out of PREF_KEYS so getPreferences() stays a pure
// Settings-surface API.
export const ONBOARDING_DONE_KEY = `${NS}onboardingDone`;

export const PREF_KEYS = {
  defaultPlatform: `${NS}defaultPlatform`,
  defaultResolution: `${NS}defaultResolution`, // '720p' | '1080p'
  defaultBitrate: `${NS}defaultBitrate`,       // number, bps
  defaultGoldenPoint: `${NS}defaultGoldenPoint`, // '1' | '0'
  defaultSetsToWin: `${NS}defaultSetsToWin`,     // '1' | '2' | '3'
};

// Hard defaults — used when the user has never opened Settings.
export const PREF_DEFAULTS = {
  defaultPlatform: 'youtube',
  defaultResolution: '720p',
  defaultBitrate: 2500000,
  defaultGoldenPoint: false,
  defaultSetsToWin: 2,
};

export async function getPreferences() {
  const entries = await AsyncStorage.multiGet(Object.values(PREF_KEYS));
  const raw = Object.fromEntries(entries);

  const bitrateStr = raw[PREF_KEYS.defaultBitrate];
  const setsStr = raw[PREF_KEYS.defaultSetsToWin];

  return {
    defaultPlatform:
      raw[PREF_KEYS.defaultPlatform] ?? PREF_DEFAULTS.defaultPlatform,
    defaultResolution:
      raw[PREF_KEYS.defaultResolution] ?? PREF_DEFAULTS.defaultResolution,
    defaultBitrate: bitrateStr
      ? parseInt(bitrateStr, 10) || PREF_DEFAULTS.defaultBitrate
      : PREF_DEFAULTS.defaultBitrate,
    defaultGoldenPoint:
      raw[PREF_KEYS.defaultGoldenPoint] === '1'
        ? true
        : raw[PREF_KEYS.defaultGoldenPoint] === '0'
        ? false
        : PREF_DEFAULTS.defaultGoldenPoint,
    defaultSetsToWin: setsStr
      ? parseInt(setsStr, 10) || PREF_DEFAULTS.defaultSetsToWin
      : PREF_DEFAULTS.defaultSetsToWin,
  };
}

export async function setPreference(key, value) {
  // Normalises booleans/numbers to strings since AsyncStorage is string-only.
  const stringified =
    typeof value === 'boolean'
      ? value
        ? '1'
        : '0'
      : value == null
      ? ''
      : String(value);
  if (stringified === '') {
    await AsyncStorage.removeItem(key);
  } else {
    await AsyncStorage.setItem(key, stringified);
  }
}
