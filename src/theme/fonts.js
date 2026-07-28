import {Platform, StyleSheet} from 'react-native';

// Body / UI face. Matches the family name inside the font files' metadata on
// iOS, and the res/font XML family resource name on Android.
export const FONT_FAMILY = Platform.select({
  ios: 'Inter 18pt',
  android: 'inter',
  default: 'sans-serif',
});

// Display face — screen titles, card names, scores, anything that should read
// as broadcast typography rather than UI chrome. Deliberately a different
// WIDTH (semi-condensed) rather than a different weight of the body face:
// that contrast is what stops the app looking like one font at ten sizes.
// A single cut is shipped; see android/app/src/main/res/font/barlow.xml.
export const FONT_DISPLAY = Platform.select({
  ios: 'Barlow Semi Condensed',
  android: 'barlow',
  default: 'sans-serif-condensed',
});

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
        next[keys[i]] =
          entry && typeof entry === 'object' && !entry.fontFamily && definesFont(entry)
            ? {fontFamily: FONT_FAMILY, ...entry}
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
