import AsyncStorage from '@react-native-async-storage/async-storage';

// What the Go Live viewfinder remembers between sessions.
//
// Separate from utils/preferences.js on purpose: that file is the Settings
// surface — values the user deliberately chose in a form. These are values the
// user chose by *using the app*, and they are written silently every time the
// viewfinder changes. Mixing the two would mean a stray tap on the format chip
// quietly rewriting a documented Settings default.
//
// Why persist at all: a club streams the same sport, in the same orientation,
// to the same destination, week after week. Resetting to padel/landscape on
// every launch makes the operator re-answer three questions the app already
// watched them answer.

const NS = 'viewfinder:';

const KEYS = {
  sport: `${NS}sport`,
  orientation: `${NS}orientation`,
  platform: `${NS}platform`,
  // Format & Quality sheet choices. Stored as strings ('720p', '30',
  // '2500000', '1'/'0'); GoLiveScreen parses them back on hydrate.
  resolution: `${NS}resolution`,
  fps: `${NS}fps`,
  bitrate: `${NS}bitrate`,
  adaptive: `${NS}adaptive`,
  recordLocally: `${NS}recordLocally`,
};

const EMPTY = {
  sport: null,
  orientation: null,
  platform: null,
  resolution: null,
  fps: null,
  bitrate: null,
  adaptive: null,
  recordLocally: null,
};

export async function getViewfinderPrefs() {
  try {
    const entries = await AsyncStorage.multiGet(Object.values(KEYS));
    const raw = Object.fromEntries(entries);
    const out = {};
    for (const [name, storageKey] of Object.entries(KEYS)) {
      out[name] = raw[storageKey] || null;
    }
    return out;
  } catch {
    // A viewfinder that can't read its own last state is not an error worth
    // showing anyone — fall back to the caller's defaults.
    return {...EMPTY};
  }
}

export async function setViewfinderPref(key, value) {
  const storageKey = KEYS[key];
  if (!storageKey) return;
  try {
    if (value == null || value === '') {
      await AsyncStorage.removeItem(storageKey);
    } else {
      await AsyncStorage.setItem(storageKey, String(value));
    }
  } catch {}
}
