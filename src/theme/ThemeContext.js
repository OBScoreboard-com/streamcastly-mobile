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
const DARK = {
  mode: 'dark',
  bg: '#0A0A0A',
  surface: '#161616',
  surfaceAlt: '#1A1A1A',
  surfaceMuted: '#111111',
  border: '#262626',
  borderStrong: '#333333',
  text: '#FFFFFF',
  textMuted: '#AAAAAA',
  textSubtle: '#888888',
  textFaint: '#666666',
  accent: '#D32F2F',
  accentOn: '#FFFFFF',
  info: '#1565C0',
  success: '#4CAF50',
  danger: '#FF6B6B',
  inputBg: '#1A1A1A',
  placeholder: '#666666',
  overlay: 'rgba(0,0,0,0.7)',
};

const LIGHT = {
  mode: 'light',
  bg: '#F4F5F7',
  surface: '#FFFFFF',
  surfaceAlt: '#FFFFFF',
  surfaceMuted: '#ECEDEF',
  border: '#E2E3E7',
  borderStrong: '#CFD1D6',
  text: '#111213',
  textMuted: '#52555A',
  textSubtle: '#74787E',
  textFaint: '#9CA0A6',
  accent: '#D32F2F',
  accentOn: '#FFFFFF',
  info: '#1565C0',
  success: '#2E7D32',
  danger: '#C62828',
  inputBg: '#FFFFFF',
  placeholder: '#9CA0A6',
  overlay: 'rgba(20,20,20,0.45)',
};

function resolvePalette(mode, systemScheme) {
  if (mode === THEME_MODES.LIGHT) return LIGHT;
  if (mode === THEME_MODES.DARK) return DARK;
  return systemScheme === 'light' ? LIGHT : DARK;
}

const ThemeContext = createContext({
  mode: THEME_MODES.DARK,
  palette: DARK,
  setMode: () => {},
});

export function ThemeProvider({children}) {
  const [mode, setModeState] = useState(THEME_MODES.DARK);
  const [systemScheme, setSystemScheme] = useState(
    Appearance.getColorScheme() || 'dark',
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
