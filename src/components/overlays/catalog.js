/**
 * Unified overlay catalog.
 *
 * One source of truth for everything that can sit in a stream's overlay stack —
 * sport scoreboards (from components/scoreboards) AND broadcast graphics (the
 * COMMON_OVERLAYS in this folder), normalised to a single item shape and tagged
 * with a `category` so the Overlay Library can offer:
 *
 *   All · Scoreboard · Lower Third · Sponsor · Titles
 *
 * This module is ADDITIVE: it imports the two existing registries rather than
 * replacing them, so the legacy single-scoreboard / CommonOverlays screens keep
 * working. New code (useOverlayStack, OverlayManager, the Overlay Library)
 * should consume this catalog instead of the two registries directly.
 *
 * Unified item shape (superset — consumers read what they need):
 *   id            catalog id (unique across both registries)
 *   name          display name
 *   category      'scoreboard' | 'lowerThird' | 'sponsor' | 'title'
 *   kind          'scoreboard' | 'common'  (which registry it came from)
 *   sports        string[] of sport ids it's offered for, or null = all sports
 *   component     the React component to render
 *   themes        string[] colourway/theme ids ([] if none)
 *   fields        [{key,label,type,default}] user-editable content fields ([])
 *   defaultPosition  anchor in the 16:9 frame
 *   accent        brand colour (scoreboards)
 *   props         fixed props merged by callers (scoreboard colourway)
 *   behaviour     'timed'|'cycling'|'triggered'|'static' (common only)
 *   full          true = full-frame card (common only)
 *   description
 */
import {TEMPLATES as SCOREBOARDS} from '../scoreboards';
import {COMMON_OVERLAYS} from './index';
import {WEB_OVERLAYS} from './webCatalog';
import PadelFullScreen from './PadelFullScreen';
import WebTierBoard from '../scoreboards/WebTierBoard';
import { WatchAlongDate, WatchAlongTime } from './WatchAlongDateTime';
import { WatchAlongTickerBlue, WatchAlongTickerTeal } from './WatchAlongTicker';

// Full-screen scoreboards: appear in the Scoreboard tab, fill the whole frame
// (full:true, widthFrac 1) and are LIVE-driven — names, games-per-set, points
// and the serve indicator come from the match (via buildScoreboardProps in
// OverlayStackCanvas), exactly like the other scoreboards. No editable fields:
// names follow the match teams. `kind:'common'` so the library tile renders the
// real art; `category:'scoreboard'` keeps it grouped with the other boards.
const FULLSCREEN_BOARDS = [
  {
    id: 'padel-fullscreen',
    name: 'Padel Full Screen',
    category: 'scoreboard',
    kind: 'common',
    sports: ['padel'],
    component: PadelFullScreen,
    themes: [],
    fields: [
      {key: 'flagAOverride', label: 'Team A Flag override', type: 'image', imageCategory: 'flag', default: ''},
      {key: 'flagBOverride', label: 'Team B Flag override', type: 'image', imageCategory: 'flag', default: ''},
      {key: 'sponsorLeftOverride', label: 'Sponsor Left logo override', type: 'image', imageCategory: 'sponsor', default: ''},
      {key: 'sponsorRightOverride', label: 'Sponsor Right logo override', type: 'image', imageCategory: 'sponsor', default: ''},
    ],
    defaultPosition: 'center',
    widthFrac: 1,
    accent: null,
    props: null,
    behaviour: 'static',
    // Shows a live match clock → the compositor must recapture every second
    // (overlayStackHash folds in the 1 Hz tick for liveClock items).
    liveClock: true,
    full: true,
    description: 'Full-screen padel scoreboard',
  },
];

export const OVERLAY_CATEGORIES = [
  {id: 'scoreboard', label: 'Scoreboard'},
  {id: 'lowerThird', label: 'Lower Third'},
  {id: 'ticker', label: 'Tickers'},
  {id: 'counter', label: 'Counters'},
  {id: 'sponsor', label: 'Sponsor'},
  {id: 'title', label: 'Titles'},
];

// Which library category each common (non-sport) overlay belongs to.
const COMMON_CATEGORY = {
  'stream-starting': 'title',
  'live-in': 'title',
  matchup: 'title',
  ticker: 'lowerThird',
  'watch-along': 'lowerThird',
  subscribe: 'lowerThird',
  // Figma static graphics
  'matchup-classic': 'title',
  'matchup-bold': 'title',
  'matchup-pro': 'title',
  'matchup-spotlight': 'title',
  // Phase-2 live graphics
  'sponsor-panel': 'sponsor',
  'player-intro': 'title',
  'match-card': 'title',
  // Scrolling tickers — their own section
  'ticker-teal': 'ticker',
  'ticker-mono': 'ticker',
  // Countdown counters — their own section
  'counter-starting': 'counter',
  'counter-livein': 'counter',
  'stream-starting-minimal': 'counter',
};

// Per-overlay width as a fraction of the 16:9 frame, used by the compositor
// (OverlayStackCanvas). Mirrors CommonOverlayLayer's WIDTH_FRAC for the common
// graphics; scoreboards take a single sensible fraction.
const COMMON_WIDTH_FRAC = {
  'stream-starting': 1.0,
  'live-in': 0.16,
  ticker: 0.94,
  // A subscribe CTA is a small corner button, not a wide bar (~13% tall here).
  subscribe: 0.27,
  matchup: 0.62,
  'watch-along': 0.94,
  // Figma static graphics: matchup cards are large centred intros.
  'matchup-classic': 0.72,
  'matchup-bold': 0.72,
  'matchup-pro': 0.72,
  'matchup-spotlight': 0.72,
  // Phase-2 live graphics: full-frame intro/match cards; sponsor panel is a
  // medium corner panel.
  'sponsor-panel': 0.34,
  'player-intro': 0.9,
  'match-card': 0.9,
  // Scrolling tickers — full-width bars.
  'ticker-teal': 0.96,
  'ticker-mono': 0.96,
  // Counters: starting-soon is full-frame; live-in is a small top-right badge.
  'counter-starting': 1.0,
  'counter-livein': 0.2,
  'stream-starting-minimal': 1.0,
};
// Tuned to match the legacy single-scoreboard sizing (StreamPreviewScreen's
// drag preview and the ~400px/35%-burn live board) so a scoreboard is the same
// size whether it rides the legacy path or the overlay stack. Exported so the
// preview screen consumes the exact same fraction and the two can't drift.
export const SCOREBOARD_WIDTH_FRAC = 0.46;

const DEFAULT_POSITION = 'bottom-left';

function fromScoreboard(s) {
  return {
    id: s.id,
    name: s.name,
    category: 'scoreboard',
    kind: 'scoreboard',
    sports: s.sports ?? null,
    component: s.component,
    themes: [],
    fields: [],
    defaultPosition: DEFAULT_POSITION,
    widthFrac: SCOREBOARD_WIDTH_FRAC,
    accent: s.accent ?? null,
    props: s.props ?? null,
    behaviour: null,
    full: false,
    description: s.description ?? '',
  };
}

function fromCommon(o) {
  return {
    id: o.id,
    name: o.name,
    category: COMMON_CATEGORY[o.id] || 'title',
    kind: 'common',
    sports: null, // common graphics are sport-agnostic
    component: o.component,
    themes: o.themes ?? [],
    fields: o.fields ?? [],
    defaultPosition: o.anchor || DEFAULT_POSITION,
    widthFrac: COMMON_WIDTH_FRAC[o.id] ?? 0.4,
    accent: null,
    props: null,
    behaviour: o.behaviour ?? 'static',
    full: !!o.full,
    // Marquee overlays re-capture each tick so the burned stream scrolls.
    marquee: !!o.marquee,
    description: '',
  };
}

// Human-curated size/position fixes for specific web overlays. webCatalog.js is
// auto-generated and assigns ONE size/position per CATEGORY (lowerThird =>
// 0.9/bottom, sponsor => 0.22/top-right, …). That's right for full-width bars
// but wrong for graphics that happen to share a category yet play a different
// role — a subscribe button, a square date badge, a poll card, a corner chip.
// Rendered height ≈ widthFrac × (16/9) ÷ artAspect, so a near-square graphic at
// 0.9 width becomes taller than the screen. Each override below sizes/places the
// graphic by what it actually is. Applied over webCatalog so we don't hand-edit
// the generated file.
// The Watch-Along overlays are a designed SET: selecting all five lays out one
// broadcast skin (channel top-left, date + time down the left rail, ticker along
// the bottom, poll bottom-right). Each carries an explicit fractional `layout`
// {x, y, w} of the 16:9 frame (top-left corner + width), derived from the web
// reference, so OverlayStackCanvas places them absolutely and they don't overlap
// the way they would on a shared anchor. Height comes from each art's aspect.
const WATCH_ALONG_LAYOUT = {
  channel: {x: 0.023, y: 0.041, w: 0.19},
  date: {x: 0.023, y: 0.72, w: 0.086},
  time: {x: 0.023, y: 0.886, w: 0.086},
  ticker: {x: 0.12, y: 0.804, w: 0.582},
  poll: {x: 0.711, y: 0.721, w: 0.269},
};
const WA = part => ({layout: WATCH_ALONG_LAYOUT[part]});
const WatchAlongDateBlue = props => <WatchAlongDate variant="blue" {...props} />;
const WatchAlongDateTeal = props => <WatchAlongDate variant="teal" {...props} />;
const WatchAlongTimeBlue = props => <WatchAlongTime variant="blue" {...props} />;
const WatchAlongTimeTeal = props => <WatchAlongTime variant="teal" {...props} />;

const WEB_LAYOUT_OVERRIDES = {
  // Subscribe CTAs — small button, lower-left.
  'web-youtube-subscribe-1': {widthFrac: 0.27, defaultPosition: 'bottom-left'},
  'web-youtube-subscribe-2': {widthFrac: 0.27, defaultPosition: 'bottom-left'},
  'web-youtube-subscribe-3': {widthFrac: 0.27, defaultPosition: 'bottom-left'},
  // Watch-Along set — coordinated layout (see WATCH_ALONG_LAYOUT above).
  'web-watch-along-channel-blue': WA('channel'),
  'web-watch-along-channel-teal': WA('channel'),
  'web-watch-along-date-blue': {
    ...WA('date'),
    component: WatchAlongDateBlue,
    fields: [],
    liveClock: true,
  },
  'web-watch-along-date-teal': {
    ...WA('date'),
    component: WatchAlongDateTeal,
    fields: [],
    liveClock: true,
  },
  'web-watch-along-time-blue': {
    ...WA('time'),
    component: WatchAlongTimeBlue,
    fields: [],
    liveClock: true,
  },
  'web-watch-along-time-teal': {
    ...WA('time'),
    component: WatchAlongTimeTeal,
    fields: [],
    liveClock: true,
  },
  'web-watch-along-ticker-blue': {
    ...WA('ticker'),
    component: WatchAlongTickerBlue,
    marquee: true,
  },
  'web-watch-along-ticker-teal': {
    ...WA('ticker'),
    component: WatchAlongTickerTeal,
    marquee: true,
  },
  'web-watch-along-poll-blue': WA('poll'),
  'web-watch-along-poll-teal': WA('poll'),
  // Square sponsor logo bug — small top-right.
  'web-sponsor-display': {widthFrac: 0.12, defaultPosition: 'top-right'},
  // Tall announcement lower third — trim so it doesn't eat a third of the frame.
  'web-blue-announcement': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-black-pill': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-black-rect': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-blue-gray': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-blue-white': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-colourful': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-green-light': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-light-dark': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-blue-red': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-blue-black-rect-announcement': {widthFrac: 0.68, defaultPosition: 'bottom'},
  'web-blue-black-rect': {widthFrac: 0.68, defaultPosition: 'bottom'},
};

// Web overlays hidden from the library PICKER but kept in the catalog so any
// already-saved stream referencing them still renders (unlike WEB_EXCLUDE,
// which removes them entirely). These baked, text-only cards are superseded by
// the Phase-2 live components with real image slots:
//   sponsor-display → SponsorPanel,  title/VS cards → PlayerIntro / MatchCard.
const LIBRARY_HIDDEN = new Set([
  // Baked web scoreboards now driven live by WebTierBoard (same original art)
  // — see WEB_SCOREBOARD_REBUILD below; hidden so the clean registry ids show.
  'web-snow-blue-tier',
  'web-aqua-slate',
  'web-red-classic',
  'web-sponsor-display',
  'web-title-fullscreen-black-gray',
  'web-title-fullscreen-dark-blue',
  'web-title-fullscreen-green-purple',
  'web-title-fullscreen-pink-gray',
  'web-title-fullscreen-blue-gray',
  'web-black-gray',
  'web-dark-blue',
  'web-green-purple',
  'web-pink-gray',
  'web-blue-black-rect',
  'web-header-footer-dark-blue',
  'web-header-footer-green-purple',
  'web-header-footer-pink-gray',
]);

// The three web "tier" scoreboards shipped as baked SVG (static art that
// ignores live score/name props). They're now backed by the live WebTierBoard
// (which drives the SAME original art with live data), so ANY reference to the
// old web-* id — including saved templates and overlay stacks created before the
// rebuild — renders live, like court-blue. (New picks use the registry ids
// snow-blue-tier / aqua-slate / red-classic; these web-* entries stay hidden
// from the library but resolve via getCatalogItem.)
const WEB_SCOREBOARD_REBUILD = {
  'web-snow-blue-tier': {theme: 'blue-tier'},
  'web-aqua-slate': {theme: 'aqua-slate'},
  'web-red-classic': {theme: 'red-classic'},
};

function withLayoutOverride(o) {
  const ov = WEB_LAYOUT_OVERRIDES[o.id];
  let merged = ov ? {...o, ...ov} : o;
  const rebuild = WEB_SCOREBOARD_REBUILD[o.id];
  if (rebuild) {
    // Swap the static art component for the live one; keep category 'scoreboard'
    // so the compositor feeds it live data via buildScoreboardProps.
    merged = {...merged, component: WebTierBoard, props: {theme: rebuild.theme}, themes: [], fields: []};
  }
  return LIBRARY_HIDDEN.has(o.id) ? {...merged, hidden: true} : merged;
}

// Web overlays we drop from the catalog ENTIRELY (not just the picker).
const WEB_EXCLUDE = new Set([
  // Superseded by the editable full-screen 'padel-fullscreen' board above — this
  // web export was a fixed, non-editable variant pinned to 42% bottom-left and
  // read as a confusing near-duplicate ("Padel Fullscreen" vs "Padel Full Screen").
  'web-padel-fullscreen',
]);

export const CATALOG = [
  ...SCOREBOARDS.map(fromScoreboard),
  ...FULLSCREEN_BOARDS,
  ...COMMON_OVERLAYS.map(fromCommon),
  // 43 web-exported overlays (already in unified item shape — see webCatalog.js).
  ...WEB_OVERLAYS.filter(o => !WEB_EXCLUDE.has(o.id)).map(withLayoutOverride),
];

export function getCatalogItem(id) {
  return CATALOG.find(o => o.id === id) || null;
}

// sports === null means the item applies to every sport.
function appliesToSport(item, sport) {
  if (!sport || item.sports == null) return true;
  return item.sports.includes(sport);
}

export function catalogForSport(sport) {
  return CATALOG.filter(o => !o.hidden && appliesToSport(o, sport));
}

export function catalogForCategory(category) {
  if (!category || category === 'all') return CATALOG.filter(o => !o.hidden);
  return CATALOG.filter(o => !o.hidden && o.category === category);
}

// Library query: optionally filter by sport and/or category. Hidden items are
// kept out of the picker but stay in CATALOG so saved instances still resolve.
export function catalogFor({sport, category} = {}) {
  return CATALOG.filter(
    o =>
      !o.hidden &&
      appliesToSport(o, sport) &&
      (!category || category === 'all' || o.category === category),
  );
}

// Build the default `fields` map for an overlay instance from its field defs
// (plus a default theme when the item has themes).
export function defaultFieldsFor(item) {
  const fields = {};
  if (!item) return fields;
  for (const f of item.fields) fields[f.key] = f.default;
  return fields;
}

let instanceSeq = 0;
function makeInstanceId(catalogId) {
  instanceSeq += 1;
  return `${catalogId}-${Date.now().toString(36)}-${instanceSeq}`;
}

/**
 * Create a fresh overlay-stack instance for a catalog item. This is the shape
 * persisted in templates.overlays (jsonb) and held in useOverlayStack:
 *   { instanceId, catalogId, category, position, theme, visible, fields }
 */
export function createOverlayInstance(catalogId, overrides = {}) {
  const item = getCatalogItem(catalogId);
  if (!item) return null;
  return {
    instanceId: makeInstanceId(catalogId),
    catalogId,
    category: item.category,
    position: item.defaultPosition,
    theme: item.themes.length ? item.themes[0] : null,
    visible: true,
    fields: defaultFieldsFor(item),
    ...overrides,
  };
}
