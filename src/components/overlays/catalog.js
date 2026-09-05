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
import {WEB_THUMBS} from './overlayThumbs';
import {WEB_ART_META} from './overlayArtMeta';
import PadelFullScreen from './PadelFullScreen';
import PickleballBlue, {colorSlots as pickleballBlueColorSlots} from '../scoreboards/PickleballBlue';
import PickleballGreen, {colorSlots as pickleballGreenColorSlots} from '../scoreboards/PickleballGreen';
import PickleballRed, {colorSlots as pickleballRedColorSlots} from '../scoreboards/PickleballRed';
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
    name: 'Padel Fullscreen',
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

/**
 * Library taxonomy, in display order. Grouped by WHAT THE GRAPHIC IS FOR, not
 * where it sits on screen: the old scheme filed Subscribe CTAs and the ten
 * Watch-Along widgets under "Lower Third" and the scrolling news crawls under
 * "Titles", purely because of their placement — which made both tabs dumping
 * grounds nobody could scan.
 *
 *   scoreboard   live match boards (sport-driven)
 *   matchup      full-screen pre-match cards: players, venue, date ("A vs B")
 *   title        full-screen announcement cards and header/footer frames
 *   lowerThird   announcement bars that ride over the action
 *   watchAlong   the co-streaming widget family (channel, date/time, poll…)
 *   counter      countdowns and clock badges
 *   subscribe    follow/subscribe CTAs
 *
 * 'ticker' and 'sponsor' are RETIRED categories, removed from the library by
 * request: their overlays carry `hidden:true` rather than being deleted, so a
 * saved stream that already uses one keeps rendering — the library just stops
 * offering them. Their ids still appear in persisted instances.
 *
 * `category` is persisted inside `templates.overlays` instances, so consumers
 * that DISPLAY a category must resolve it from the catalog item (via
 * catalogId), never trust the stored string — old saves carry the old ids.
 * Only 'scoreboard' is load-bearing in logic; it kept its id for exactly that
 * reason.
 */
export const OVERLAY_CATEGORIES = [
  {id: 'scoreboard', label: 'Scoreboards'},
  {id: 'matchup', label: 'Matchups'},
  {id: 'title', label: 'Titles'},
  {id: 'lowerThird', label: 'Lower Thirds'},
  {id: 'watchAlong', label: 'Watch-Along'},
  {id: 'counter', label: 'Timers'},
  {id: 'subscribe', label: 'Subscribe'},
];

/**
 * Overlays retired when the library moved to the web's real graphics, mapped to
 * the web overlay that replaced each.
 *
 * This matters because a missing catalog item FAILS SILENTLY: OverlayStackCanvas
 * does `if (!item) return null`, so a saved stream carrying one of these ids
 * would simply lose that layer with nothing to explain where it went. Remapping
 * at load keeps the layer, in the graphic the web would have used.
 *
 * `live-in` has no entry because the web has no countdown overlay at all. It
 * maps to `counter-livein`, the surviving mobile countdown, which is the same
 * top-right MM:SS badge in a different design — the honest nearest thing.
 *
 * Keep indefinitely: these ids are persisted inside `templates.overlays`, so
 * they never stop turning up in real data.
 */
export const LEGACY_OVERLAY_IDS = {
  subscribe: 'web-youtube-subscribe-1',
  'ticker-teal': 'web-rolling-text-1',
  'ticker-mono': 'web-rolling-text-2',
  'matchup-classic': 'web-title-fullscreen-black-gray',
  'matchup-bold': 'web-title-fullscreen-dark-blue',
  'matchup-pro': 'web-title-fullscreen-green-purple',
  'matchup-spotlight': 'web-title-fullscreen-pink-gray',
  'live-in': 'counter-livein',
};

/**
 * Rewrite a saved overlay stack onto ids that still exist.
 *
 * Fields are dropped for a remapped layer: the replacement is a different
 * graphic with different field keys, so carrying them over would leave stale
 * values keyed to nothing. Position, scale and visibility survive, because
 * those are the user's placement decisions and mean the same on any overlay.
 * A layer whose id is neither active nor legacy is dropped rather than kept as
 * a phantom the editor cannot render.
 */
export function migrateOverlayStack(stack) {
  if (!Array.isArray(stack)) return [];
  return stack
    .map(inst => {
      if (!inst?.catalogId) return null;
      if (getCatalogItem(inst.catalogId)) return inst;
      const replacement = LEGACY_OVERLAY_IDS[inst.catalogId];
      const item = replacement ? getCatalogItem(replacement) : null;
      if (!item) return null;
      return {
        ...inst,
        catalogId: replacement,
        category: item.category,
        theme: item.themes.length ? item.themes[0] : null,
        fields: defaultFieldsFor(item),
        customColors: {},
      };
    })
    .filter(Boolean);
}

// Which library category each common (non-sport) overlay belongs to.
// NOTE: entries here for a DISABLED overlay are inert (nothing looks them up)
// and are kept so re-enabling one needs no change in this file.
const COMMON_CATEGORY = {
  'stream-starting': 'title',
  'live-in': 'title',
  subscribe: 'subscribe',
  // Figma static graphics
  'matchup-classic': 'matchup',
  'matchup-bold': 'matchup',
  'matchup-pro': 'matchup',
  'matchup-spotlight': 'matchup',
  // Scrolling tickers — their own section
  'ticker-teal': 'ticker',
  'ticker-mono': 'ticker',
  // Countdown counters — their own section
  'counter-starting': 'counter',
  'counter-livein': 'counter',
  'stream-starting-minimal': 'counter',
  // Clock / timer badges
  'clock-wall': 'counter',
  'clock-match': 'counter',
};

// Per-overlay width as a fraction of the 16:9 frame, used by the compositor
// (OverlayStackCanvas). Mirrors CommonOverlayLayer's WIDTH_FRAC for the common
// graphics; scoreboards take a single sensible fraction.
const COMMON_WIDTH_FRAC = {
  'stream-starting': 1.0,
  'live-in': 0.16,
  // A subscribe CTA is a small corner button, not a wide bar (~13% tall here).
  subscribe: 0.27,
  // Figma static graphics: matchup cards are large centred intros.
  'matchup-classic': 0.72,
  'matchup-bold': 0.72,
  'matchup-pro': 0.72,
  'matchup-spotlight': 0.72,
  // Scrolling tickers — full-width bars.
  'ticker-teal': 0.96,
  'ticker-mono': 0.96,
  // Counters: starting-soon is full-frame; live-in is a small top-right badge.
  'counter-starting': 1.0,
  'counter-livein': 0.2,
  'stream-starting-minimal': 1.0,
  // Clock / timer badges — compact corner chips.
  'clock-wall': 0.17,
  'clock-match': 0.17,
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
    // Colour slots are hand-authored for the built boards — their roles already
    // have names (see components/scoreboards/index.js).
    defaultColor: s.defaultColor ?? null,
    colorLabels: s.colorLabels ?? null,
    colorGroups: s.colorGroups ?? null,
    colorHiddenByGame: s.colorHiddenByGame ?? null,
    colorLiterals: null,
    // Capability descriptor (web parity: OverlayConfig.configs). It says what an
    // overlay SUPPORTS, and the inspector renders exactly those controls — so a
    // graphic never offers a switch that changes nothing. Every scoreboard draws
    // team names, hence both name capabilities by default.
    configs: {hasCustomTeamNames: true, hasAbbreviateTeamNames: true, ...(s.configs || {})},
    description: s.description ?? '',
  };
}

/**
 * Text fields that follow the LIVE match instead of holding a fixed string.
 *
 * On the web these overlays render `customMainText ?? `${teamA} VS ${teamB}``
 * (hooks/use-title-overlay.ts) — the names come from the match, and the typed
 * text is an override that only applies when the overlay's `useCustomTeamNames`
 * is on. The mobile arts were extracted with the PLACEHOLDER baked in as a
 * plain field, so a title card said "PLAYER A VS PLAYER B" forever no matter
 * who was playing. This table restores the binding.
 *
 * Sources: 'matchup' = "A VS B", 'teamA' / 'teamB' = one side's name.
 */
const LIVE_TEXT_FIELDS = {
  // Matchup lower thirds — one combined title line.
  'web-black-gray': {f1: 'matchup'},
  'web-dark-blue': {f1: 'matchup'},
  'web-green-purple': {f1: 'matchup'},
  'web-pink-gray': {f1: 'matchup'},
  'web-blue-black-rect': {f2: 'matchup'},
  // Fullscreen title cards — a field per side.
  'web-title-fullscreen-black-gray': {f1: 'teamA', f2: 'teamB'},
  'web-title-fullscreen-dark-blue': {f1: 'teamA', f2: 'teamB'},
  'web-title-fullscreen-green-purple': {f1: 'teamA', f2: 'teamB'},
  'web-title-fullscreen-pink-gray': {f1: 'teamA', f2: 'teamB'},
  'web-title-fullscreen-blue-gray': {f2: 'teamA', f3: 'teamB'},
  // The bundled Figma matchup cards had the same problem from the other
  // direction — their own labels were plain fields stuck on "TEAM A"/"TEAM B".
  'matchup-classic': {labelA: 'teamA', labelB: 'teamB'},
  'matchup-bold': {labelA: 'teamA', labelB: 'teamB'},
  'matchup-pro': {labelA: 'teamA', labelB: 'teamB'},
  'matchup-spotlight': {labelA: 'teamA', labelB: 'teamB'},
};

/** The live string for a bound field, given the match's team names. */
export function liveFieldValue(source, teamA, teamB) {
  const a = teamA || 'Team A';
  const b = teamB || 'Team B';
  if (source === 'matchup') return `${a} VS ${b}`;
  if (source === 'teamA') return a;
  if (source === 'teamB') return b;
  return null;
}

/**
 * Resolve an overlay instance's text fields for rendering.
 *
 * Web parity: a live-bound field shows the match value UNLESS the instance has
 * `useCustomTeamNames` set AND the user actually typed something — the same
 * `overlay?.useCustomTeamNames ? textField : undefined` gate the web applies.
 * Everything else is a plain field and keeps its stored value.
 */
export function resolveOverlayFields(item, instance, {teamA, teamB} = {}) {
  const live = LIVE_TEXT_FIELDS[item?.id];
  const out = {};
  for (const f of item?.fields || []) {
    const stored = instance?.fields?.[f.key];
    const source = live?.[f.key];
    if (source) {
      const typed = instance?.useCustomTeamNames ? String(stored ?? '').trim() : '';
      out[f.key] = typed || liveFieldValue(source, teamA, teamB);
      continue;
    }
    out[f.key] = stored !== undefined ? stored : f.default;
  }
  return out;
}

/** Whether an overlay has any field that tracks the live match. */
export function hasLiveTextFields(itemId) {
  return !!LIVE_TEXT_FIELDS[itemId];
}

/** Which live source (if any) drives a given field — used by the inspector. */
export function liveFieldSource(itemId, key) {
  return LIVE_TEXT_FIELDS[itemId]?.[key] ?? null;
}

/** Web parity: a 3-character acronym, e.g. "Ravens United" -> "RAV". */
export function abbreviateTeamName(name) {
  const clean = String(name ?? '').trim();
  if (!clean) return clean;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 3) return words.slice(0, 3).map(w => w[0]).join('').toUpperCase();
  if (words.length === 2) return (words[0].slice(0, 2) + words[1][0]).toUpperCase();
  return clean.slice(0, 3).toUpperCase();
}

/**
 * The names a scoreboard instance should draw. An overlay with
 * `hasCustomTeamNames` can pin its own names (a lower third naming the
 * commentators, say, while the board above shows the teams); one with
 * `hasAbbreviateTeamNames` can shorten them to fit a narrow bug. Both are
 * per-instance, so two boards in the same stack can differ.
 */
export function overlayTeamNames(item, instance, teamA, teamB) {
  const configs = item?.configs || {};
  let a = teamA;
  let b = teamB;
  if (configs.hasCustomTeamNames && instance?.useCustomTeamNames) {
    a = instance.teamAName || a;
    b = instance.teamBName || b;
  }
  if (configs.hasAbbreviateTeamNames && instance?.abbreviateTeamNames) {
    a = abbreviateTeamName(a);
    b = abbreviateTeamName(b);
  }
  return {teamA: a, teamB: b};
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
    // Live-clock overlays re-capture each tick so the burned time stays true.
    liveClock: !!o.liveClock,
    configs: withLiveConfigs(o.id, o.configs),
    defaultColor: o.defaultColor ?? null,
    colorLabels: o.colorLabels ?? null,
    colorGroups: o.colorGroups ?? null,
    colorHiddenByGame: o.colorHiddenByGame ?? null,
    colorLiterals: null,
    description: '',
  };
}

/**
 * Fold a web art's derived colour slots (attached to the component by
 * makeWebOverlay) onto its catalog item, so the inspector can offer them.
 * Skipped when the item already declares slots by hand, and skipped for lazy
 * arts — reading `component.colorSlots` would load the SVG at catalog import,
 * which is the whole cost this path exists to avoid. The inspector hydrates
 * via overlayColorModel once the overlay is actually on the stack.
 */
function withDerivedColors(o) {
  if (o.defaultColor || o.component?.lazy || !o.component?.colorSlots) return o;
  const {defaultColor, colorLabels, colorGroups, literals} = o.component.colorSlots;
  if (!Object.keys(defaultColor).length) return o;
  return {...o, defaultColor, colorLabels, colorGroups, colorLiterals: literals};
}

function withThumb(o) {
  const thumb = WEB_THUMBS[o.id];
  return thumb ? {...o, thumb} : o;
}

/**
 * An overlay whose text tracks the match needs the custom-names toggle, because
 * that switch is exactly what the web gates its custom text on.
 */
function withLiveConfigs(id, configs) {
  if (!hasLiveTextFields(id)) return configs ?? null;
  return {hasCustomTeamNames: true, ...(configs || {})};
}

/** Advertise the art's crest slots so the compositor knows to fill them. */
function withCrestSupport(o) {
  if (o.hasCrests) return o;
  // Lazy arts: never read `component.hasCrests` here — that getter loads XML.
  if (o.component?.lazy) {
    return WEB_ART_META[o.id]?.hasCrests ? {...o, hasCrests: true} : o;
  }
  return o.component?.hasCrests ? {...o, hasCrests: true} : o;
}

// Per-layer crest/flag overrides. Web arts with `hasCrests` already consume
// `crestAOverride` / `crestBOverride` (OverlayStackCanvas); scoreboards read
// the same keys as a stand-in for the stream's flag/logo. Both are `type:
// 'image'` so every inspector (OverlayManager, OverlayInspector, the template
// editor) can open the Media Library instead of a text box. imageCategory is
// left unset so the picker offers Flags and Crests together — locking to one
// made it impossible to pick a flag for a "crest" slot and vice versa.
const CREST_OVERRIDE_FIELDS = [
  {key: 'crestAOverride', label: 'Team A crest / flag', type: 'image', default: ''},
  {key: 'crestBOverride', label: 'Team B crest / flag', type: 'image', default: ''},
];

function withImageOverrides(o) {
  const keys = new Set((o.fields || []).map(f => f.key));
  if (keys.has('crestAOverride') || keys.has('flagAOverride') || keys.has('imageA')) {
    return o;
  }
  if (!o.hasCrests && o.category !== 'scoreboard') return o;
  return {...o, fields: [...(o.fields || []), ...CREST_OVERRIDE_FIELDS]};
}

/**
 * Which Media Library tab a field should open on. Sponsor and player slots
 * stay locked; crest/flag slots (and anything unset) show every tab so the
 * operator can pick a flag or a crest for the same badge.
 */
export function mediaPickerCategory(imageCategory) {
  if (imageCategory === 'sponsor' || imageCategory === 'player') return imageCategory;
  return undefined;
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
// which removes them entirely).
//
// The title cards, header/footers, lower thirds and sponsor bug used to sit
// here too, parked when their live replacements were removed. The web offers
// all of them, so they are back in the picker — only genuine duplicates stay
// hidden.
const LIBRARY_HIDDEN = new Set([
  // The ONLY things hidden are the three baked tier boards, because the SAME
  // art is now offered live under the clean registry ids (snow-blue-tier /
  // aqua-slate / red-classic). They stay in the catalog
  // so streams saved against the old ids keep resolving.
  'web-snow-blue-tier',
  'web-aqua-slate',
  'web-red-classic',

  // Rolling Text 1 / 2 — the web's news crawls. Removed from the picker by
  // request. HIDDEN rather than excluded, deliberately: they are the migration
  // target for the retired `ticker-teal` / `ticker-mono` (see
  // LEGACY_OVERLAY_IDS), so dropping them from the catalog outright would make
  // migrateOverlayStack resolve nothing and silently delete that layer from
  // every stream saved with the old tickers — the exact failure the migration
  // exists to prevent. Hidden keeps those streams rendering while taking the
  // overlays out of the library.
  //
  // The library still offers a scrolling crawl: the two Watch-Along Tickers
  // are marquees too, drawn by the hand-written WatchAlongTicker component
  // rather than from art. What is gone is the standalone full-width news
  // crawl — the Watch-Along pair carry a fixed `layout` and are meant to be
  // used together as a set, so they are not a drop-in for it.
  //
  // The marquee machinery (WebOverlay.setMarqueeField, WEB_MARQUEE_FIELDS)
  // stays wired to these two and works — un-hiding either id brings a working
  // crawl straight back.
  'web-rolling-text-1',
  'web-rolling-text-2',
]);

// The three web "tier" scoreboards shipped as baked SVG (static art that
// ignores live score/name props). They're now backed by the hand-drawn
// Pickleball boards, so ANY reference to the old web-* id — including saved
// templates and overlay stacks created before the rebuild — renders live AND
// gets the same twelve editable colour roles as a freshly added board. (New picks use the registry ids
// snow-blue-tier / aqua-slate / red-classic; these web-* entries stay hidden
// from the library but resolve via getCatalogItem.)
const WEB_SCOREBOARD_REBUILD = {
  'web-snow-blue-tier': {component: PickleballBlue, slots: pickleballBlueColorSlots},
  'web-aqua-slate': {component: PickleballGreen, slots: pickleballGreenColorSlots},
  'web-red-classic': {component: PickleballRed, slots: pickleballRedColorSlots},
};

/**
 * Web arts whose text slots are NEWS CRAWLS, and therefore scroll.
 *
 * webCatalog.js is generated from the web export and shipped these as ordinary
 * static text, which made a crawl the one thing it must never be: fixed. Worse,
 * setField condenses anything too wide to fit, so the arts' own 149-character
 * default rendered at 59% width — squashed instead of scrolling, and degrading
 * the more text you type.
 *
 * The override lives here rather than in webCatalog.js because that file is
 * generated and says not to edit it by hand; regenerating would silently drop
 * the fix.
 *
 * `marquee: true` is what makes it reach the broadcast: OverlayStackCanvas
 * passes `tick` for a marquee item, and stackHash folds `marquee` in so the
 * stack actually re-captures each second. Without the flag the offset would
 * never advance in the burned frame.
 */
const WEB_MARQUEE_FIELDS = {
  'web-rolling-text-1': ['f1'],
  'web-rolling-text-2': ['f1'],
};

function withMarquee(o) {
  const marqueeFields = WEB_MARQUEE_FIELDS[o.id];
  if (!marqueeFields) return o;
  return {...o, marquee: true, marqueeFields};
}

function withLayoutOverride(o) {
  const ov = WEB_LAYOUT_OVERRIDES[o.id];
  let merged = ov ? {...o, ...ov} : o;
  const rebuild = WEB_SCOREBOARD_REBUILD[o.id];
  if (rebuild) {
    // Swap the baked art for the hand-drawn board, so a stream saved against
    // the old id gets the same twelve editable colour roles as a new one.
    merged = {
      ...merged,
      component: rebuild.component,
      props: null,
      themes: [],
      fields: [],
      ...rebuild.slots,
      colorLiterals: null,
    };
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
  ...WEB_OVERLAYS.filter(o => !WEB_EXCLUDE.has(o.id))
    .map(withMarquee)
    .map(withLayoutOverride)
    .map(withThumb)
    .map(withDerivedColors)
    .map(withCrestSupport)
    .map(o => ({...o, configs: withLiveConfigs(o.id, o.configs)})),
].map(withImageOverrides);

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
 *   { instanceId, catalogId, category, position, scale, theme, visible,
 *     fields, customColors }
 *
 * `customColors` starts empty on purpose: an instance stores only the colour
 * slots the user actually changed, so re-theming an overlay in the catalog
 * still reaches streams that were saved before the change.
 */
export function createOverlayInstance(catalogId, overrides = {}) {
  const item = getCatalogItem(catalogId);
  if (!item) return null;
  return {
    instanceId: makeInstanceId(catalogId),
    catalogId,
    category: item.category,
    position: item.defaultPosition,
    scale: 1,
    theme: item.themes.length ? item.themes[0] : null,
    visible: true,
    fields: defaultFieldsFor(item),
    customColors: {},
    ...overrides,
  };
}
