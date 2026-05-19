import React, {createContext, useContext, useEffect, useMemo, useState} from 'react';
import {Appearance} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Persisted under the same namespace as other user preferences (see
// utils/preferences.js). Lives here rather than there because the value
// is also read at app-mount time before the Settings screen runs.
export const THEME_MODE_KEY = 'pref:themeMode';

export const THEME_MODES = {SYSTEM: 'system', LIGHT: 'light', DARK: 'dark'};

// Semantic palette tokens — screens reference these, not raw hex values.
// Adding a new screen-level colour? Add the token here and update both
// palettes so light/dark stay in sync.
//
// Source of truth: design-tokens.json (web app). Hex values below come from
// the obscoreboard.com /stream design tokens — keep them aligned so the
// mobile UI reads as the same product as the web.
const DARK = {
  mode: 'dark',
  bg: '#171717',         // palette.dark-gray
  surface: '#1C1C1C',    // background.bg4
  surfaceAlt: '#1C1C1C',
  surfaceMuted: '#0A0A0A',
  border: '#262626',
  borderStrong: '#333333',
  text: '#F4F4F4',       // palette.white
  textMuted: '#CBCBCB',  // palette.light-gray
  textSubtle: '#737373', // palette.mixed / text5
  textFaint: '#525252',
  accent: '#156289',     // palette.blue — primary CTA / active state
  accentOn: '#FFFFFF',
  info: '#475569',       // background.bg5 — slate, secondary highlights
  success: '#22C55E',    // palette.green
  danger: '#DC2626',     // palette.red — Go Live / destructive
  inputBg: '#1C1C1C',
  placeholder: '#737373',
  overlay: 'rgba(0,0,0,0.7)',
};

const LIGHT = {
  mode: 'light',
  bg: '#FFFFFF',          // background.primary
  surface: '#FFFFFF',
  surfaceAlt: '#FFFFFF',
  surfaceMuted: '#F4F4F4', // palette.white (light surface)
  border: '#CBCBCB',       // palette.light-gray
  borderStrong: '#737373', // palette.mixed
  text: '#0A0A0A',         // text.primary
  textMuted: '#1C1C1C',    // text4
  textSubtle: '#737373',   // text5 / palette.mixed
  textFaint: '#9CA3AF',
  accent: '#156289',       // palette.blue
  accentOn: '#FFFFFF',
  info: '#475569',         // background.bg5
  success: '#22C55E',
  danger: '#DC2626',
  inputBg: '#FFFFFF',
  placeholder: '#737373',
  overlay: 'rgba(0,0,0,0.45)',
};

function resolvePalette(mode, systemScheme) {
  if (mode === THEME_MODES.LIGHT) return LIGHT;
  if (mode === THEME_MODES.DARK) return DARK;
  return systemScheme === 'dark' ? DARK : LIGHT;
}

const ThemeContext = createContext({
  mode: THEME_MODES.LIGHT,
  palette: LIGHT,
  setMode: () => {},
});

export function ThemeProvider({children}) {
  const [mode, setModeState] = useState(THEME_MODES.LIGHT);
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
