// Thin, crash-safe wrapper around react-native-haptic-feedback.
//
// The native module may not be linked yet (e.g. before a rebuild after install),
// so both the require and every trigger are guarded — haptics simply no-op
// until the app is rebuilt, rather than throwing.
let RNHaptic = null;
try {
  RNHaptic = require('react-native-haptic-feedback').default;
} catch {
  RNHaptic = null;
}

const OPTS = {enableVibrateFallback: false, ignoreAndroidSystemSettings: false};

function trigger(type) {
  try {
    RNHaptic?.trigger(type, OPTS);
  } catch {}
}

// A light tap — used when a point is awarded. Subtle on iOS (Taptic
// impactLight), a short tick on Android.
export function scorePointHaptic() {
  trigger('impactLight');
}

// A firmer double-feel for stronger moments (set/match point, going live).
export function impactMedium() {
  trigger('impactMedium');
}

export function notifySuccess() {
  trigger('notificationSuccess');
}
