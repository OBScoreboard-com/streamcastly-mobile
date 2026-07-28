import React, {createContext, useContext, useEffect, useMemo, useState} from 'react';
import {Appearance} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Persisted under the same namespace as other user preferences (see
// utils/preferences.js). Lives here rather than there because the value
// is also read at app-mount time before the Settings screen runs.
export const THEME_MODE_KEY = 'pref:themeMode';

export const THEME_MODES = {SYSTEM: 'system', LIGHT: 'light', DARK: 'dark'};

import {FONT_DISPLAY, FONT_FAMILY} from './fonts';

// Semantic palette tokens — screens reference these, not raw hex values.
// Adding a new screen-level colour? Add the token here and update both
// palettes so light/dark stay in sync.
//
// ---------------------------------------------------------------------------
// "Court Night" — the house palette. Two deliberate decisions worth keeping:
//
//  1. NOTHING HERE IS A LIBRARY DEFAULT. The previous palette was the Tailwind
//     slate ramp (#0F172A / #334155 / #64748B / #E2E8F0 …) with Open Color
//     blue-7 on top, i.e. the exact colours every generated dashboard ships
//     with. These neutrals are mixed warm — a faint olive cast, uneven steps —
//     so they read as chosen rather than imported.
//
//  2. THE ACCENT IS A BALL, NOT A BRAND BLUE. Racket-sport yellow-green. It
//     also has to sit as far from red as possible: this is a live-broadcast
//     app, and "LIVE" must never be confusable with "primary action". That
//     rules out the amber/coral family entirely.
//
// The accent is used as a foreground colour ~85 times against ~7 fills, so it
// has to stay legible as text in BOTH modes. Dark mode gets the bright cut;
// light mode drops to a deep moss of the same hue, which reads on paper and
// still takes white text when filled. Hence accentOn differing per mode.
// ---------------------------------------------------------------------------
const DARK = {
  mode: 'dark',
  fontFamily: FONT_FAMILY,
  fontDisplay: FONT_DISPLAY,
  bg: '#0B0C09',         // near-black, faintly olive
  surface: '#17190F',    // panel
  surfaceAlt: '#1A1D16',
  surfaceMuted: '#111310', // inset / muted fill
  border: '#282B23',
  borderStrong: '#3D4136',
  text: '#F4F5EE',
  textMuted: '#C3C7B8',
  textSubtle: '#8B9082',
  textFaint: '#6A6E63',
  accent: '#C2EF4F',     // primary CTA / active state (court yellow-green)
  accentOn: '#101208',   // text/icons ON an accent fill — dark, not white
  accentDeep: '#8FBB25', // darker accent (gradients/depth)
  accentBright: '#DCFB8A', // bright highlight — focus rings, accents
  info: '#6E8CA0',       // dusty steel — the one cool colour, for info states
  success: '#3FBF8F',    // teal-leaning, so it can't be read as the accent
  danger: '#E4463C',     // Go Live / destructive
  gold: '#E9A93C',       // rating stars / celebratory highlights
  inputBg: '#141610',
  placeholder: '#7B8073',
  overlay: 'rgba(6,7,5,0.74)',

  // Depth tokens — backdrop gradients, accent glows, elevated surfaces,
  // hairline highlights, shadow colour.
  gradientFrom: '#090A07',
  gradientTo: '#12140E',
  glow: 'rgba(194,239,79,0.16)',
  glowSoft: 'rgba(194,239,79,0.07)',
  elevated: '#1E211A',
  hairline: 'rgba(255,255,255,0.06)',
  shadow: '#000000',
};

const LIGHT = {
  mode: 'light',
  fontFamily: FONT_FAMILY,
  fontDisplay: FONT_DISPLAY,
  bg: '#FAFAF5',         // warm paper, not #FFFFFF
  surface: '#FFFFFF',
  surfaceAlt: '#FFFFFF',
  surfaceMuted: '#F0F0E7',
  border: '#E2E2D6',
  borderStrong: '#A8AB9B',
  text: '#15170F',
  textMuted: '#3D4136',
  textSubtle: '#6C7064',
  textFaint: '#8D9182',
  accent: '#4F6B0F',     // deep moss — same hue as dark mode, legible on paper
  accentOn: '#FFFFFF',
  accentDeep: '#3B510A',
  accentBright: '#6E9418',
  info: '#4A667A',
  success: '#127C6C',
  danger: '#C7362C',
  gold: '#B87A0E',
  inputBg: '#FFFFFF',
  placeholder: '#8D9182',
  // Scrim behind modals/sheets. Deep enough to clearly separate the sheet from
  // the (light) page beneath it — 0.40 read as barely-there on white.
  overlay: 'rgba(21,23,15,0.55)',

  gradientFrom: '#FFFFFF',
  gradientTo: '#F1F1E6',
  glow: 'rgba(79,107,15,0.10)',
  glowSoft: 'rgba(79,107,15,0.04)',
  elevated: '#FFFFFF',
  hairline: 'rgba(21,23,15,0.07)',
  shadow: '#15170F',
};

function resolvePalette(mode, systemScheme) {
  if (mode === THEME_MODES.LIGHT) return LIGHT;
  if (mode === THEME_MODES.DARK) return DARK;
  return systemScheme === 'dark' ? DARK : LIGHT;
}

const ThemeContext = createContext({
  mode: THEME_MODES.DARK,
  palette: DARK,
  setMode: () => {},
});

export function ThemeProvider({children}) {
  // Default to System — the app follows the device's light/dark setting until
  // the user explicitly picks Light or Dark in Settings (persisted, overrides
  // this on hydration).
  const [mode, setModeState] = useState(THEME_MODES.SYSTEM);
  const [systemScheme, setSystemScheme] = useState(
    Appearance.getColorScheme() || 'light',
  );
  const [ready, setReady] = useState(false);

  // Hydrate the persisted preference on mount.
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(THEME_MODE_KEY)
      .then(saved => {
        if (cancelled) return;
        if (
          saved === THEME_MODES.LIGHT ||
          saved === THEME_MODES.DARK ||
          saved === THEME_MODES.SYSTEM
        ) {
          setModeState(saved);
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Track system theme changes (only matters when mode === 'system').
  useEffect(() => {
    const sub = Appearance.addChangeListener(({colorScheme}) => {
      setSystemScheme(colorScheme || 'dark');
    });
    return () => sub.remove();
  }, []);

  const setMode = async next => {
    setModeState(next);
    try {
      await AsyncStorage.setItem(THEME_MODE_KEY, next);
    } catch {}
  };

  const palette = useMemo(
    () => resolvePalette(mode, systemScheme),
    [mode, systemScheme],
  );

  const value = useMemo(
    () => ({mode, palette, setMode, ready}),
    [mode, palette, ready],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
