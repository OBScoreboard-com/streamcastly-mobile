import React, {createContext, useContext} from 'react';

// ── THE APP IS DARK. THERE IS NO SWITCH. ────────────────────────────────────
//
// By request: no light palette, no System option, no persisted preference, no
// Appearance listener. This is a broadcast tool — the screens that matter most
// (the viewfinder, the live screen) were already pinned dark regardless of the
// setting, because a glowing phone makes for poor live video and an operator
// judges exposure off the feed. A theme switch that half the app ignored was
// offering a choice it could not honour.
//
// WHAT WENT WITH IT: the LIGHT palette, `THEME_MODES`, `THEME_MODE_KEY`
// ('pref:themeMode'), `setMode`, and the Appearance subscription. Any value
// still sitting in storage under the old key is simply never read — harmless,
// and not worth a migration to delete.
//
// Bringing light back means restoring the LIGHT palette and `resolvePalette`
// from git history, not writing them again; the tokens below are one half of a
// pair that was kept in lockstep, and `isDark` is the flag every native
// material (blur styles, the tab bar) keys off.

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
  // The dim behind a modal. Lighter than a blackout ON PURPOSE: the sheet in
  // front of it is frosted glass (components/ui/FrostedPanel.js), and a panel's
  // blur is only visible if there is something behind it worth blurring.
  overlay: 'rgba(5,9,13,0.58)',
  // The frosted SHEET surface. `panelTint` rides over a real blur and is what
  // the content actually sits on. Matched to the Go Live side panes' scrim, so
  // a modal and a pane read as the same material. `panelSolid` is the whole
  // surface where no blur is drawn: Android, and iOS under Reduce Transparency.
  panelTint: 'rgba(6,9,13,0.62)',
  panelSolid: '#1B232E',

  // Depth tokens — backdrop gradients, accent glows, elevated surfaces,
  // hairline highlights, shadow colour.
  gradientFrom: '#0A0E13',
  gradientTo: '#11161C',
  glow: 'rgba(77,171,247,0.38)',
  glowSoft: 'rgba(77,171,247,0.15)',
  elevated: '#1B232E',
  hairline: 'rgba(255,255,255,0.07)',
  shadow: '#000000',
  // ── The docked tab bar ────────────────────────────────────────────────
  // A FROSTED panel: a real backdrop blur, one scrim for legibility, one quiet
  // edge. It used to be a "liquid glass" object — a sheen gradient, an interior
  // depth gradient, a bright top rim and a lensed selection droplet, all
  // simulating light falling on a curved pane. That was removed by request; the
  // blur is the material now and nothing pretends to be lit. Four tokens is the
  // whole surface, and adding a fifth is a sign the glass is creeping back.
  //
  // `isDark` is true when this palette is the dark one. Needed where a native
  // view has to be told which appearance to use — the blur material behind the
  // tab bar — because `mode` may be 'system' and only the resolved palette
  // knows.
  isDark: true,
  // OVER A REAL BLUR (iOS). This one is a BALANCING ACT, so the number is low
  // on purpose and should not be raised without looking at the bar on a bright
  // photo AND on a near-black screen:
  //   • legibility wants a DARKER scrim — a blur defocuses contrast, it does
  //     not remove it, and a white shirt scrolling under an 11pt label wins;
  //   • but a frosted panel on a near-black background has to LIFT, not darken.
  //     A translucent dark panel on #0C1116 is invisible; that is exactly how an
  //     early version of this bar rendered.
  // UIKit's dark materials resolve LIGHTER than what sits behind them, so the
  // material is what does the lifting and this only takes the edge off hot
  // spots. Push it much past a quarter and you cancel the lift and get the
  // "painted panel" this design has already been dug out of once.
  barScrim: 'rgba(24,31,42,0.22)',
  // WITHOUT a blur (Android — see the note in the tab bar for why). Nearly
  // opaque, because unblurred content showing through a half-transparent panel
  // is muddy rather than translucent. Apple does the same when Reduce
  // Transparency is on, and this doubles as that fallback.
  barSolid: 'rgba(28,35,46,0.94)',
  // One quiet edge to separate the panel from a busy photo behind it. Uniform,
  // not a top-only "rim highlight" — the rim was the light model, and the light
  // model is gone.
  barEdge: 'rgba(255,255,255,0.10)',
  // The sliding selection chip. FLAT: no border, no rim, no gradient. It marks
  // which slot is live and gives the target a home; the accent colour and the
  // heavier glyph stroke carry the rest.
  barIndicator: 'rgba(255,255,255,0.10)',
};

const ThemeContext = createContext({mode: 'dark', palette: DARK, ready: true});

// Constant, so the identity never changes and nothing re-renders for a theme
// that cannot move. `mode` and `ready` are kept in the shape for the handful of
// callers that destructure them; `ready` was a gate on reading the persisted
// preference and there is nothing left to wait for.
const VALUE = {mode: 'dark', palette: DARK, ready: true};

export function ThemeProvider({children}) {
  return <ThemeContext.Provider value={VALUE}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
