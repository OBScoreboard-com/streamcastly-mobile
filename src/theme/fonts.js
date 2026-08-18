import {Platform, StyleSheet} from 'react-native';

// Body / UI face — PRETENDARD.
//
// ── WHY THIS IS A MAP AND NOT A STRING ──────────────────────────────────────
// League Spartan, which this replaced, ships every cut under ONE family name
// ("League Spartan" + subfamily Medium/SemiBold/Bold/…), so iOS could be handed
// `fontFamily: 'League Spartan'` and left to pick the face off `fontWeight`.
//
// Pretendard does not. Its static cuts use the legacy four-style family model,
// so only Regular and Bold live in the family "Pretendard" — Medium is its own
// family "Pretendard Medium", SemiBold is "Pretendard SemiBold", and so on.
// Handing iOS `fontFamily: 'Pretendard'` at weight 500/600/800 therefore finds
// nothing and falls back to San Francisco WITHOUT AN ERROR, which is most of
// this app's type: the scale runs 400/500/600/700/800.
//
// So on iOS a weight is resolved to the PostScript name of its own file. That
// is the same fix `components/overlays/overlayFonts.js` already documents for
// the broadcast arts — "collapse family + weight into the single PostScript
// name of a bundled file" — applied to the UI face.
//
// ANDROID keeps the simple path: `res/font/pretendard.xml` binds one file per
// weight, so the family name plus `fontWeight` resolves correctly there.
//
// INTER AND LEAGUE SPARTAN ARE STILL SHIPPED and must stay. Several exported
// broadcast overlays ask for them by name (see components/overlays/overlayFonts
// .js), and overlayFonts.test.js reads the real font directory and fails if a
// family an art uses has gone missing.
const IOS_FACES = {
  400: 'Pretendard-Regular',
  500: 'Pretendard-Medium',
  600: 'Pretendard-SemiBold',
  700: 'Pretendard-Bold',
  800: 'Pretendard-ExtraBold',
  900: 'Pretendard-Black',
};

const ANDROID_FAMILY = 'pretendard';

/**
 * The nearest shipped cut. A weight we do not bundle snaps to a real Pretendard
 * face, never to a system fallback — 300 asking for Light must still be
 * Pretendard, just the lightest one here.
 *
 * TIES GO HEAVIER (650 → Bold, not SemiBold), which is what CSS font-matching
 * does above 500 and what anyone specifying a between-weight is reaching for.
 * `<=` while walking ascending is what implements that.
 */
function nearestWeight(weight) {
  const n = Number(weight) || 400;
  const have = [400, 500, 600, 700, 800, 900];
  let best = have[0];
  for (const w of have) if (Math.abs(w - n) <= Math.abs(best - n)) best = w;
  return best;
}

/**
 * The style fragment for a UI weight. Always use this rather than naming a
 * family by hand — on iOS the family IS the weight, and the two cannot be set
 * independently.
 */
export function uiFont(weight = '400') {
  const w = nearestWeight(weight);
  if (Platform.OS === 'ios') return {fontFamily: IOS_FACES[w]};
  if (Platform.OS === 'android') return {fontFamily: ANDROID_FAMILY, fontWeight: String(w)};
  return {fontWeight: String(w)};
}

// The regular face, for the handful of places that need a bare family string.
// Anything that also sets a weight must go through `uiFont` instead.
export const FONT_FAMILY = Platform.select({
  ios: IOS_FACES[400],
  android: ANDROID_FAMILY,
  default: 'sans-serif',
});

// Display face — screen titles, card names, numerals. ALSO Pretendard: one
// family carries the whole app, and hierarchy comes from WEIGHT (the display
// presets run at 800 against body copy at 400/500). Pretendard ships all six
// cuts, so that step is real and not a synthesised bold.
export const FONT_DISPLAY = FONT_FAMILY;

// Properties that DEFINE a font, as opposed to ones that merely adjust how
// text is placed (textAlign, lineHeight, letterSpacing, textTransform…).
//
// Only the defining ones may pull in the body face, and the distinction is
// load-bearing: modifier styles get composed LAST in a style array
// (`[styles.headline, {color}, styles.centerText]`), so if a bare
// `{textAlign: 'center'}` carried a family it would silently override the
// display face of whatever it was modifying. That is exactly what happened to
// the two centred onboarding intro headlines — they rendered in Inter while
// every other step got the condensed face.
const FONT_PROPS = ['fontSize', 'fontWeight', 'fontStyle'];

function definesFont(s) {
  for (let i = 0; i < FONT_PROPS.length; i++) {
    if (FONT_PROPS[i] in s) return true;
  }
  return false;
}

// React 19 dropped `defaultProps` support for function components, and RN's
// <Text> is one — the old `Text.defaultProps.style = {fontFamily}` trick is a
// silent no-op here, which is why iOS was rendering system San Francisco
// everywhere except the handful of components that set fontFamily by hand.
//
// Instead we wrap StyleSheet.create and give every text-ish entry the body
// face. An explicit `fontFamily` in the style always wins (it is spread last),
// so display-face styles and third-party icon fonts are untouched.
//
// This MUST run before any module that calls StyleSheet.create at import time,
// so it executes as an import side effect and index.js imports it first.
function patchStyleSheet() {
  const create = StyleSheet.create;
  if (!create || create.__fontPatched) return;

  const patched = function (styles) {
    if (styles && typeof styles === 'object') {
      const next = {};
      const keys = Object.keys(styles);
      for (let i = 0; i < keys.length; i++) {
        const entry = styles[keys[i]];
        // WEIGHT-AWARE, because on iOS the family and the weight are the same
        // choice (see IOS_FACES). A flat `fontFamily: FONT_FAMILY` here would
        // have pinned every patched style to Regular and quietly thrown away
        // every bold in the app.
        next[keys[i]] =
          entry && typeof entry === 'object' && !entry.fontFamily && definesFont(entry)
            ? {...uiFont(entry.fontWeight), ...entry}
            : entry;
      }
      return create.call(StyleSheet, next);
    }
    return create.call(StyleSheet, styles);
  };
  patched.__fontPatched = true;

  try {
    StyleSheet.create = patched;
  } catch (e) {
    console.warn('Could not install the global font family:', e);
  }
}

patchStyleSheet();
