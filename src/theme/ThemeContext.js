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
// Premium house palette (intentionally chosen for the mobile app — a confident
// azure accent on blue-tinted cinematic darks). This diverges from the web's
// muted #156289 brand by design; the goal is a more premium, broadcast feel.
// Keep light & dark in lockstep when adding tokens.
//
// A warm olive-neutral variant with a yellow-green accent ("Court Night",
// 9b14be6) shipped briefly and was reverted in full by request — palette only;
// the typography scale and layout work from that commit stayed. Two constraints
// it surfaced are worth keeping in mind before changing colour again:
//
//  - `danger` is Go Live. Nothing in the accent family may drift toward red.
//  - The accent is a FOREGROUND colour ~85 times against ~7 fills, so judge a
//    replacement as text on these darks, not as a button fill. Azure is dark
//    enough to take white text, so `accentOn` is #FFFFFF in both modes — read it
//    from the palette rather than hardcoding, since that has not always held.
const DARK = {
  mode: 'dark',
  fontFamily: FONT_FAMILY,
  fontDisplay: FONT_DISPLAY,
  bg: '#0C1116',         // deep blue-black
  surface: '#151C24',    // panel
  surfaceAlt: '#151C24',
  surfaceMuted: '#10161C', // inset / muted fill
  border: '#232D38',
  borderStrong: '#36424F',
  text: '#F5F8FB',
  textMuted: '#C5CFD9',
  textSubtle: '#8A97A5',
  textFaint: '#5C6672',
  accent: '#1C7ED6',     // primary CTA / active state (azure)
  accentOn: '#FFFFFF',
  accentDeep: '#1565B0', // darker accent (gradients/depth)
  accentBright: '#4DABF7', // bright highlight — glows, focus rings, accents
  info: '#64748B',       // slate, secondary highlights
  success: '#22C55E',
  danger: '#EF4444',     // Go Live / destructive (vivid)
  gold: '#FF9F0A',       // rating stars / celebratory highlights
  inputBg: '#141B23',
  placeholder: '#8A97A5',
  overlay: 'rgba(5,9,13,0.72)',

  // Depth tokens — backdrop gradients, accent glows, elevated surfaces,
  // hairline highlights, shadow colour.
  gradientFrom: '#0A0E13',
  gradientTo: '#11161C',
  glow: 'rgba(77,171,247,0.38)',
  glowSoft: 'rgba(77,171,247,0.15)',
  elevated: '#1B232E',
  hairline: 'rgba(255,255,255,0.07)',
  shadow: '#000000',
  // ── Glass (the floating tab bar) ──────────────────────────────────────
  // A translucent panel that lets the content behind tint it. React Native has
  // no backdrop-filter and this app ships no native blur module, so the depth
  // comes from alpha + a sheen + a rim highlight rather than a real blur.
  // `glassRim` is the bright line along the TOP edge only — the light a curved
  // pane catches, and the detail that sells glass more than the tint does.
  // True when this palette is the dark one. Needed where a native view has to
  // be told which appearance to use — the blur material behind the tab bar —
  // because `mode` may be 'system' and only the resolved palette knows.
  isDark: true,
  // Glass over a NEAR-BLACK background has to LIFT, not darken. A translucent
  // dark panel on #0C1116 is invisible — which is exactly how the first attempt
  // rendered. Apple's dark materials are lighter than what sits behind them,
  // and that is what makes the panel read as a surface at all.
  //
  // ONE tint, used with or without a native blur underneath. Splitting it into
  // "with blur" and "without blur" values meant the bar's visibility depended on
  // correctly detecting the native module — and that detection was wrong under
  // the New Architecture, so the bar rendered with a 7% wash and disappeared.
  // At 62% the panel reads on its own and the blur adds depth through the
  // remaining 38% instead of being load-bearing.
  glassBase: 'rgba(46,56,72,0.62)',
  // The tint used when a REAL blur sits underneath (iOS). Far lighter than
  // glassBase — the material does the work and the content is supposed to
  // bleed through; 62% on top of a blur read as a painted panel. Kept as a
  // separate token (not a runtime detection — that failed once) because the
  // platforms genuinely need different densities.
  // Whisper-light: the tint's only job over a real blur is a hint of the
  // app's blue — every extra point of alpha here converts "glass" into
  // "painted panel". The pane's structure comes from the EDGE, not the body.
  glassTint: 'rgba(40,50,66,0.12)',
  glassRim: 'rgba(255,255,255,0.5)',
  glassEdge: 'rgba(255,255,255,0.28)',
  glassSheen: '#FFFFFF',
  glassSheenOpacity: 0.1,
  // Bottom-edge interior shade. Kept barely-there: at 0.28 it gave the pane
  // MASS, and mass is what made the bar read as a hard plate instead of
  // glass. Just enough for the light to have a direction.
  glassDepth: '#000000',
  glassDepthOpacity: 0.1,
  // The sliding "droplet" that marks the focused tab — glass on glass, so it
  // lifts (white) in dark mode the same way the panel itself does. The edge
  // is deliberately near-invisible: a drawn outline made the lens read as a
  // chip; a soft body with only a top rim reads as curvature.
  glassActive: 'rgba(255,255,255,0.11)',
  glassActiveEdge: 'rgba(255,255,255,0.08)',
};

const LIGHT = {
  mode: 'light',
  fontFamily: FONT_FAMILY,
  fontDisplay: FONT_DISPLAY,
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#E2E8F0',
  borderStrong: '#94A3B8',
  text: '#0F172A',
  textMuted: '#334155',
  textSubtle: '#64748B',
  textFaint: '#94A3B8',
  accent: '#1C7ED6',
  accentOn: '#FFFFFF',
  accentDeep: '#1565B0',
  accentBright: '#4DABF7',
  info: '#64748B',
  success: '#16A34A',
  danger: '#DC2626',
  gold: '#F59F00',
  inputBg: '#FFFFFF',
  placeholder: '#94A3B8',
  // Scrim behind modals/sheets. Deep enough to clearly separate the sheet from
  // the (light) page beneath it — 0.40 read as barely-there on white.
  overlay: 'rgba(15,23,42,0.55)',

  gradientFrom: '#FFFFFF',
  gradientTo: '#EEF2F7',
  glow: 'rgba(28,126,214,0.14)',
  glowSoft: 'rgba(28,126,214,0.06)',
  elevated: '#FFFFFF',
  hairline: 'rgba(15,23,42,0.06)',
  shadow: '#0F172A',
  // Glass — see the dark palette for what each token does. On light surfaces
  // the sheen has to be far stronger to register at all, and the rim becomes
  // near-white rather than a low-alpha wash.
  isDark: false,
  // Light mode is the mirror image: the background is already white, so the
  // panel reads by being slightly RECESSED and edged, not by lifting.
  glassBase: 'rgba(250,252,255,0.72)',
  glassTint: 'rgba(250,252,255,0.26)',
  glassRim: 'rgba(255,255,255,0.98)',
  glassEdge: 'rgba(15,23,42,0.12)',
  glassSheen: '#FFFFFF',
  glassSheenOpacity: 0.5,
  glassDepth: '#0F172A',
  glassDepthOpacity: 0.05,
  // On the light panel a white droplet is invisible, so it tints accent-ward
  // instead — same role, opposite direction, like the recessed panel itself.
  glassActive: 'rgba(28,126,214,0.09)',
  glassActiveEdge: 'rgba(28,126,214,0.08)',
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
