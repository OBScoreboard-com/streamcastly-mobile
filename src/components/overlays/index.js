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
import RollingTicker from './RollingTicker';
import SubscribePopup from './SubscribePopup';
import MatchupIntro from './MatchupIntro';
import WatchAlongLower from './WatchAlongLower';
import SponsorPanel from './SponsorPanel';
import PlayerIntro from './PlayerIntro';
import MatchCard from './MatchCard';
import MatchupBold from './MatchupBold';
import MatchupClassic from './MatchupClassic';
import MatchupPro from './MatchupPro';
import MatchupSpotlight from './MatchupSpotlight';
import {TickerTeal, TickerMono} from './ScrollingTicker';
import {LiveInCounter} from './CounterOverlays';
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
      {key: 'logoA', label: 'Side A crest', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'logoB', label: 'Side B crest', type: 'image', imageCategory: 'crest', default: ''},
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

  // Phase-2 live graphics with real, bindable image slots (sample fallback).
  {
    id: 'sponsor-panel',
    name: 'Sponsor Panel',
    component: SponsorPanel,
    anchor: 'bottom-right',
    full: false,
    behaviour: 'static',
    themes: ['light', 'dark', 'blue'],
    fields: [
      {key: 'heading', label: 'Heading', type: 'text', default: 'OUR PARTNERS'},
      {key: 'logo1', label: 'Sponsor 1', type: 'image', imageCategory: 'sponsor', default: ''},
      {key: 'logo2', label: 'Sponsor 2', type: 'image', imageCategory: 'sponsor', default: ''},
      {key: 'logo3', label: 'Sponsor 3', type: 'image', imageCategory: 'sponsor', default: ''},
    ],
  },
  {
    id: 'player-intro',
    name: 'Player Introduction',
    component: PlayerIntro,
    anchor: 'center',
    full: false,
    behaviour: 'static',
    themes: ['blue', 'dark', 'green'],
    fields: [
      {key: 'photo', label: 'Player photo', type: 'image', imageCategory: 'player', default: ''},
      {key: 'flag', label: 'National flag', type: 'image', imageCategory: 'flag', default: ''},
      {key: 'name', label: 'Player name', type: 'text', default: 'P. V. Sindhu'},
      {key: 'country', label: 'Country', type: 'text', default: 'India'},
      {key: 'ranking', label: 'Ranking', type: 'text', default: 'WR #7'},
      {key: 'tournament', label: 'Tournament', type: 'text', default: ''},
    ],
  },
  {
    id: 'match-card',
    name: 'Match Card',
    component: MatchCard,
    anchor: 'center',
    full: false,
    behaviour: 'static',
    themes: ['blue', 'dark', 'green'],
    fields: [
      {key: 'tournament', label: 'Tournament', type: 'text', default: 'World Tour Finals'},
      {key: 'tournamentLogo', label: 'Tournament logo', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'teamA', label: 'Side A name', type: 'text', default: 'India'},
      {key: 'crestA', label: 'Side A crest', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'flagA', label: 'Side A flag', type: 'image', imageCategory: 'flag', default: ''},
      {key: 'teamB', label: 'Side B name', type: 'text', default: 'Indonesia'},
      {key: 'crestB', label: 'Side B crest', type: 'image', imageCategory: 'crest', default: ''},
      {key: 'flagB', label: 'Side B flag', type: 'image', imageCategory: 'flag', default: ''},
      {key: 'venue', label: 'Venue', type: 'text', default: 'Istora Senayan, Jakarta'},
      {key: 'datetime', label: 'Date & time', type: 'text', default: 'Today · 7:30 PM'},
    ],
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
