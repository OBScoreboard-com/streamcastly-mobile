/**
 * Common (non-sport) overlay registry. Each entry describes a broadcast graphic
 * that can be toggled on during a "Common" stream, its anchor in the 16:9 frame,
 * the themes it supports, and the user-configurable fields the CommonOverlays
 * configurator renders.
 *
 * behaviour:
 *   timed     — shows a live MM:SS countdown (driven by countdownSeconds)
 *   cycling   — rotates through `messages` lines every few seconds
 *   triggered — hidden until the user taps it live, then auto-hides
 */
import LiveInBadge from './LiveInBadge';
import SubscribePopup from './SubscribePopup';
import MatchupBold from './MatchupBold';
import MatchupClassic from './MatchupClassic';
import MatchupPro from './MatchupPro';
import MatchupSpotlight from './MatchupSpotlight';
import {TickerTeal, TickerMono} from './ScrollingTicker';
import {LiveInCounter} from './CounterOverlays';
import {ClockBadge, MatchTimer} from './ClockOverlays';
import StreamStartingCounter from './StreamStartingCounter';

export const COMMON_OVERLAYS = [
  {
    id: 'live-in',
    name: 'Live-In Badge',
    component: LiveInBadge,
    anchor: 'top-right',
    behaviour: 'timed',
    themes: [],
    fields: [
      {key: 'label', label: 'Label', type: 'text', default: 'LIVE IN:'},
      {key: 'countdownSeconds', label: 'Countdown (seconds)', type: 'number', default: 300},
    ],
  },
  {
    id: 'subscribe',
    name: 'Subscribe Pop-up',
    component: SubscribePopup,
    anchor: 'bottom-left',
    behaviour: 'triggered',
    themes: ['textured', 'pill', 'flat'],
    fields: [{key: 'handle', label: 'Channel / handle', type: 'text', default: '@yourchannel'}],
  },

  // ── Figma static graphics ─────────────────────────────────────────────────
  // Flattened SVG exports (no editable text) — full-screen matchup intro cards
  // shown on trigger. (The flattened lower thirds were removed; use the editable
  // web-* lower thirds for editable Title/Subtitle.)
  {
    id: 'matchup-classic',
    name: 'Matchup — Classic',
    component: MatchupClassic,
    anchor: 'center',
    full: true,
    behaviour: 'static',
    themes: [],
    fields: [
      {key: 'header', label: 'Header', type: 'text', default: 'TODAY’S MATCHUP'},
      {key: 'imageA', label: 'Left image', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'labelA', label: 'Left label', type: 'text', default: 'TEAM A'},
      {key: 'imageB', label: 'Right image', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'labelB', label: 'Right label', type: 'text', default: 'TEAM B'},
      {key: 'footer', label: 'Footer', type: 'text', default: 'TOURNAMENT FINALS'},
    ],
  },
  {
    id: 'matchup-bold',
    name: 'Matchup — Bold',
    component: MatchupBold,
    anchor: 'center',
    full: true,
    behaviour: 'static',
    themes: [],
    fields: [
      {key: 'header', label: 'Header', type: 'text', default: 'TODAY’S MATCHUP'},
      {key: 'subtitle', label: 'Subtitle', type: 'text', default: 'CHAMPIONSHIP SERIES'},
      {key: 'imageA', label: 'Left image', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'labelA', label: 'Left label', type: 'text', default: 'TEAM A'},
      {key: 'imageB', label: 'Right image', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'labelB', label: 'Right label', type: 'text', default: 'TEAM B'},
      {key: 'footer', label: 'Footer', type: 'text', default: 'TOURNAMENT FINALS'},
    ],
  },
  {
    id: 'matchup-pro',
    name: 'Matchup — Pro',
    component: MatchupPro,
    anchor: 'center',
    full: true,
    behaviour: 'static',
    themes: [],
    fields: [
      {key: 'header', label: 'Header', type: 'text', default: 'TODAY’S MATCHUP'},
      {key: 'subtitle', label: 'Subtitle', type: 'text', default: 'CHAMPIONSHIP SERIES'},
      {key: 'imageA', label: 'Left image', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'labelA', label: 'Left label', type: 'text', default: 'TEAM A'},
      {key: 'imageB', label: 'Right image', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'labelB', label: 'Right label', type: 'text', default: 'TEAM B'},
      {key: 'footer', label: 'Footer', type: 'text', default: 'TOURNAMENT FINAL'},
    ],
  },
  {
    id: 'matchup-spotlight',
    name: 'Matchup — Spotlight',
    component: MatchupSpotlight,
    anchor: 'center',
    full: true,
    behaviour: 'static',
    themes: [],
    fields: [
      {key: 'header', label: 'Header', type: 'text', default: 'TODAY’S MATCHUP'},
      {key: 'subtitle', label: 'Subtitle', type: 'text', default: 'CHAMPIONSHIP SERIES'},
      {key: 'imageA', label: 'Left photo', type: 'image', imageCategory: 'player', default: ''},
      {key: 'labelA', label: 'Left label', type: 'text', default: 'TEAM A'},
      {key: 'imageB', label: 'Right photo', type: 'image', imageCategory: 'player', default: ''},
      {key: 'labelB', label: 'Right label', type: 'text', default: 'TEAM B'},
      {key: 'footer', label: 'Footer', type: 'text', default: 'TOURNAMENT FINAL'},
    ],
  },

  // Scrolling tickers — full-width lower-thirds whose status line scrolls
  // (marquee). Their own "Tickers" section in the Add-Overlay library.
  {
    id: 'ticker-teal',
    name: 'Scrolling Ticker — Teal',
    component: TickerTeal,
    anchor: 'bottom',
    full: false,
    behaviour: 'static',
    marquee: true,
    themes: [],
    fields: [
      {key: 'badge', label: 'Badge', type: 'text', default: 'LIVE'},
      {key: 'message', label: 'Scrolling text', type: 'multiline', default: 'LIVE • Team A 2–1 Team B • 78’ | Team A Holding Possession Well As They Look To Close Out The Game While Team B Pushes Forward In Search Of A Late Equalizer'},
    ],
  },
  {
    id: 'ticker-mono',
    name: 'Scrolling Ticker — Mono',
    component: TickerMono,
    anchor: 'bottom',
    full: false,
    behaviour: 'static',
    marquee: true,
    themes: [],
    fields: [
      {key: 'badge', label: 'Badge', type: 'text', default: 'LIVE'},
      {key: 'message', label: 'Scrolling text', type: 'multiline', default: 'LIVE • Team A 2–1 Team B • 78’ | Team A Holding Possession Well As They Look To Close Out The Game While Team B Pushes Forward In Search Of A Late Equalizer'},
    ],
  },

  // Countdown counters — dynamic MM:SS via the 'timed' behaviour. Their own
  // "Counters" section. Starting-Soon is full-screen; Live-In sits top-right.
  {
    id: 'counter-starting',
    name: 'Stream Starting',
    component: StreamStartingCounter,
    anchor: 'center',
    full: true,
    behaviour: 'timed',
    themes: [],
    fields: [
      {key: 'title', label: 'Title', type: 'text', default: 'STREAM STARTING'},
      {key: 'countdownSeconds', label: 'Countdown (seconds)', type: 'number', default: 300},
    ],
  },
  {
    id: 'counter-livein',
    name: 'Live In (top-right)',
    component: LiveInCounter,
    anchor: 'top-right',
    full: false,
    behaviour: 'timed',
    themes: [],
    fields: [
      {key: 'label', label: 'Label', type: 'text', default: 'LIVE IN:'},
      {key: 'countdownSeconds', label: 'Countdown (seconds)', type: 'number', default: 300},
    ],
  },

  // Clock / timer badges — PRISM-style live time overlays. `liveClock` folds
  // the 1 Hz tick into the stack hash so the burned copy stays current.
  {
    id: 'clock-wall',
    name: 'Clock (local time)',
    component: ClockBadge,
    anchor: 'top-right',
    full: false,
    behaviour: 'static',
    liveClock: true,
    themes: ['dark', 'light', 'accent'],
    fields: [{key: 'label', label: 'Label (optional)', type: 'text', default: ''}],
  },
  {
    id: 'clock-match',
    name: 'Match Timer',
    component: MatchTimer,
    anchor: 'top-center',
    full: false,
    behaviour: 'static',
    liveClock: true,
    themes: ['dark', 'light', 'accent'],
    fields: [{key: 'label', label: 'Label', type: 'text', default: 'MATCH TIME'}],
  },
];

export function getOverlay(id) {
  return COMMON_OVERLAYS.find(o => o.id === id) || null;
}

// Build the default config map (used to seed the configurator / a new template).
export function defaultCommonConfig() {
  const cfg = {};
  for (const o of COMMON_OVERLAYS) {
    const props = {};
    for (const f of o.fields) props[f.key] = f.default;
    if (o.themes.length) props.theme = o.themes[0];
    cfg[o.id] = {enabled: false, ...props};
  }
  return cfg;
}
