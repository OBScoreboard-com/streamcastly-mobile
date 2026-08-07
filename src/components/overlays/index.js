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
 *
 * ── MOBILE-ONLY ─────────────────────────────────────────────────────────────
 * EVERY graphic in this file is mobile-only: none of them exists in the web app
 * (OBScoreboard_Frontend). They came from this project's own Figma work, not
 * from `lib/_svgs/`, and cover things the web has no equivalent for at all —
 * countdowns, a wall clock, a match timer, scrolling tickers and the matchup
 * intro cards.
 *
 * That means:
 *  - There is no web source to diff them against, so the parity tests
 *    (__tests__/overlays/webBoardPorts.test.js) do not cover them.
 *  - Changing one is a product decision, not a sync — you are not "fixing
 *    drift", because there is nothing to drift from.
 *  - The ported web graphics live in `webCatalog.js` instead; anything with a
 *    `web-` id prefix has a counterpart in the web registry.
 *
 * The full inventory, including which of these are match-aware, is in
 * docs/overlay-inventory.txt.
 */
// Disabled with the eight graphics below — the web's own overlays replaced
// them. Re-enable the imports together with the entries.
// import LiveInBadge from './LiveInBadge';
// import SubscribePopup from './SubscribePopup';
// import MatchupBold from './MatchupBold';
// import MatchupClassic from './MatchupClassic';
// import MatchupPro from './MatchupPro';
// import MatchupSpotlight from './MatchupSpotlight';
// import {TickerTeal, TickerMono} from './ScrollingTicker';
import {LiveInCounter} from './CounterOverlays';
import {ClockBadge, MatchTimer} from './ClockOverlays';
import StreamStartingCounter from './StreamStartingCounter';

export const COMMON_OVERLAYS = [
  /* ── DISABLED — replaced by the web's real overlays ───────────────────────
     These eight graphics were this project's own Figma work with no
     counterpart in OBScoreboard_Frontend. The library now offers the ported
     web equivalents instead, so they are commented out here (kept for easy
     re-enable — uncomment the block AND the imports at the top of this file).

     What replaced each:
       subscribe        -> web-youtube-subscribe-1 / -2 / -3
       ticker-teal      -> web-rolling-text-1
       ticker-mono      -> web-rolling-text-2
       matchup-classic  -> web-title-fullscreen-black-gray
       matchup-bold     -> web-title-fullscreen-dark-blue
       matchup-pro      -> web-title-fullscreen-green-purple
       matchup-spotlight-> web-title-fullscreen-pink-gray
       live-in          -> NOTHING. The web has no countdown overlay of any
                           kind, so this is the one entry disabled without a
                           replacement. `counter-livein` (still active, below)
                           is the nearest surviving equivalent — it is also a
                           top-right MM:SS countdown, so the capability is not
                           lost even though this specific badge is.

     Streams saved with any of these ids keep working: LEGACY_OVERLAY_IDS in
     catalog.js remaps them to the web overlay listed above at load time.
     Without that they would silently vanish from the stack, because
     OverlayStackCanvas skips a layer whose catalog item is missing.


  // MOBILE-ONLY. A pre-roll countdown badge; the web app has no equivalent
  // graphic at all, so there is nothing to sync it against.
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
  // MOBILE-ONLY. This project's own Figma subscribe CTA — NOT one of the three
  // ported `web-youtube-subscribe-*` graphics in webCatalog.js, which are the
  // web's. Both sets ship; changing this one does not affect those.
  {
    id: 'subscribe',
    name: 'Subscribe Pop-up',
    component: SubscribePopup,
    anchor: 'bottom-left',
    behaviour: 'triggered',
    themes: ['textured', 'pill', 'flat'],
    fields: [{key: 'handle', label: 'Channel / handle', type: 'text', default: '@yourchannel'}],
  },

  // ── Figma matchup intro cards — MOBILE-ONLY ───────────────────────────────
  // Full-screen intro cards shown on trigger. The web has no matchup card, so
  // these are a product decision rather than a port; the parity tests skip them.
  //
  // They are NOT flattened art despite coming from Figma: every field below is
  // editable, and `labelA`/`labelB` are additionally MATCH-AWARE — bound to the
  // live team names through LIVE_TEXT_FIELDS in catalog.js, so they follow the
  // match instead of sitting on "TEAM A"/"TEAM B". Renaming either key breaks
  // that binding silently, because an unbound field just renders its default.
  //
  // (The flattened Figma lower thirds were removed; use the editable web-*
  // lower thirds for editable Title/Subtitle.)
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
  // MOBILE-ONLY (see the matchup header above). labelA/labelB are match-aware.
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
  // MOBILE-ONLY (see the matchup header above). labelA/labelB are match-aware.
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
  // MOBILE-ONLY (see the matchup header above). labelA/labelB are match-aware;
  // note this one's images are `player` photos, not crests.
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

  // Scrolling tickers — MOBILE-ONLY. Full-width lower-thirds with their own
  // "Tickers" section in the Add-Overlay library.
  //
  // NOT duplicates of the ported `web-rolling-text-1`/`-2` in webCatalog.js —
  // those are the web's own crawls, and they are what replaced these.
  //
  // Both scroll ON AIR, which is easy to doubt given the burned frame is a
  // still: `marquee: true` makes the compositor pass `tick` and makes
  // stackHash re-capture each second, and anim.js's <Marquee> falls back to a
  // tick-derived offset whenever `animated` is false. The web arts get the
  // same behaviour through WebOverlay.setMarqueeField.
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
  // MOBILE-ONLY (see the Tickers header above). Mono variant of the crawl.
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
     ─────────────────────────────────────────────────────────────────── */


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
