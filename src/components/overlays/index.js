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
import StreamStartingCard from './StreamStartingCard';
import LiveInBadge from './LiveInBadge';
import RollingTicker from './RollingTicker';
import SubscribePopup from './SubscribePopup';
import MatchupIntro from './MatchupIntro';
import WatchAlongLower from './WatchAlongLower';
import makeSvgOverlay from './SvgGraphic';
// Figma-exported static graphics (full-screen matchup cards). The flattened
// lower-third exports were dropped: their text is baked into vector paths (no
// editable <text> nodes), so the editable web lower thirds (web-* in
// webCatalog.js) cover lower thirds instead.
import matchup1 from '../../assets/overlays/matchup/matchup1';
import matchup3 from '../../assets/overlays/matchup/matchup3';
import matchup4 from '../../assets/overlays/matchup/matchup4';

export const COMMON_OVERLAYS = [
  {
    id: 'stream-starting',
    name: 'Stream Starting',
    component: StreamStartingCard,
    anchor: 'center',
    full: true,
    behaviour: 'timed',
    themes: ['dark', 'red'],
    fields: [
      {key: 'title', label: 'Title', type: 'text', default: 'STREAM STARTING IN'},
      {key: 'note', label: 'Wait message', type: 'text', default: 'Please wait — we’ll be live shortly'},
      {key: 'countdownSeconds', label: 'Countdown (seconds)', type: 'number', default: 180},
    ],
  },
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
    id: 'ticker',
    name: 'Rolling Ticker',
    component: RollingTicker,
    anchor: 'bottom',
    behaviour: 'cycling',
    themes: [],
    fields: [
      {key: 'messages', label: 'Messages (one per line)', type: 'multiline', default: 'Welcome to the stream\nFollow & subscribe for more'},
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
  {
    id: 'matchup',
    name: 'Matchup Intro',
    component: MatchupIntro,
    anchor: 'center',
    full: true,
    behaviour: 'triggered',
    themes: ['blue', 'dark', 'green'],
    fields: [
      {key: 'title', label: 'Title', type: 'text', default: 'TODAY’S MATCHUP'},
      {key: 'subtitle', label: 'Venue / subtitle', type: 'text', default: ''},
      {key: 'teamA', label: 'Side A', type: 'text', default: 'TEAM A'},
      {key: 'teamB', label: 'Side B', type: 'text', default: 'TEAM B'},
      {key: 'time', label: 'When', type: 'text', default: ''},
    ],
  },
  {
    id: 'watch-along',
    name: 'Watch-Along Lower',
    component: WatchAlongLower,
    anchor: 'bottom',
    behaviour: 'static',
    themes: [],
    fields: [{key: 'message', label: 'Status line', type: 'text', default: 'LIVE · Watch along'}],
  },

  // ── Figma static graphics ─────────────────────────────────────────────────
  // Flattened SVG exports (no editable text) — full-screen matchup intro cards
  // shown on trigger. (The flattened lower thirds were removed; use the editable
  // web-* lower thirds for editable Title/Subtitle.)
  {
    id: 'matchup-classic',
    name: 'Matchup — Classic',
    component: makeSvgOverlay(matchup1),
    anchor: 'center',
    full: true,
    behaviour: 'triggered',
    themes: [],
    fields: [],
  },
  {
    id: 'matchup-bold',
    name: 'Matchup — Bold',
    component: makeSvgOverlay(matchup3),
    anchor: 'center',
    full: true,
    behaviour: 'triggered',
    themes: [],
    fields: [],
  },
  {
    id: 'matchup-pro',
    name: 'Matchup — Pro',
    component: makeSvgOverlay(matchup4),
    anchor: 'center',
    full: true,
    behaviour: 'triggered',
    themes: [],
    fields: [],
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
