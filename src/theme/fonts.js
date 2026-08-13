import {Platform, StyleSheet} from 'react-native';

// Body / UI face — LEAGUE SPARTAN. Matches the family name inside the font
// files' metadata on iOS, and the res/font XML family resource name on Android.
//
// Shipped as six STATIC cuts (400/500/600/700/800/900), instantiated from
// Google's variable `LeagueSpartan[wght].ttf` because React Native cannot select
// a weight off a variable axis: Android's res/font family binds one FILE per
// weight, and iOS resolves a face by PostScript name. See the six
// `LeagueSpartan-*.ttf` in assets/fonts and android/.../res/font/league_spartan.xml.
//
// INTER IS STILL SHIPPED and must stay: it is no longer the app's face, but
// several exported broadcast overlays ask for it by name (see
// components/overlays/overlayFonts.js), and overlayFonts.test.js reads the real
// font directory and fails if a family an art uses is missing.
export const FONT_FAMILY = Platform.select({
  ios: 'League Spartan',
  android: 'league_spartan',
  default: 'sans-serif',
});

// Display face — screen titles, card names, scores. ALSO League Spartan, by
// request: one family carries the whole app.
//
// This drops a WIDTH contrast the previous pairing had. Barlow Semi Condensed
// against Inter meant a title and a paragraph differed in proportion, not just
// in size, and that is a stronger separator than weight — a single family at
// ten sizes is the thing the old comment here warned about. What replaces it is
// a WEIGHT step with real distance in it: the display presets run at 800 while
// body copy stays 400/500, so titles are still unmistakably a different tier.
// League Spartan ships all six cuts, so that step is real and not a synthesised
// bold. If the app ever starts reading flat, this is the first place to look.
//
// Barlow is still bundled (assets/fonts + res/font/barlow.xml) — the hand-built
// broadcast graphics pin it as BROADCAST_DISPLAY, and it is what a returning
// width contrast would use.
export const FONT_DISPLAY = Platform.select({
  ios: 'League Spartan',
  android: 'league_spartan',
  default: 'sans-serif',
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
