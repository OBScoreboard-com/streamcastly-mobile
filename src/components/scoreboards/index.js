/**
 * Scoreboard template registry.
 *
 * To add a new template: drop a component in this folder following the same
 * forwardRef + props contract, then append one entry to TEMPLATES below — no
 * other file needs to change.
 *
 * Component prop contract (superset — components read what they need):
 *   teamA, teamB         player/team names
 *   pointsA, pointsB     current game point (string e.g. '40' / 'Ad')
 *   gamesA, gamesB       games won this set (legacy flat boards)
 *   setsA, setsB         sets won (legacy 3-column boards)
 *   sets                 [{a,b,current?}] per-set/game columns (new boards)
 *   flagA, flagB         emoji flag or null
 *   seedA, seedB         optional seed label
 *   sponsors             [url] sponsor logos (boards with a sponsor footer)
 *   clock                'MM:SS' match clock or null
 *   theme                colourway (RacketBug)
 *   servingTeam          'A' | 'B' | null
 *   width                pixel width; component computes height from its viewBox
 *
 * `sports` tags which sports a template is offered for; `props` are fixed props
 * merged in by callers (e.g. a RacketBug colourway).
 */
// Only the five Broadcast boards are active for now. The rest are commented out
// (kept for easy re-enable) — uncomment the import + its TEMPLATES entry below.
// import CourtBlue from './CourtBlue';
// import ClassicDark from './ClassicDark';
// import BroadcastRed from './BroadcastRed';
// import ClubMinimal from './ClubMinimal';
// import RacketBug from './RacketBug';
// import BadmintonBoard from './BadmintonBoard';
// Disabled with the five Broadcast boards (see the MOBILE-ONLY block below).
// import BroadcastDark, {colorSlots as darkColorSlots} from './BroadcastDark';
// import BroadcastViolet, {colorSlots as violetColorSlots} from './BroadcastViolet';
// import BroadcastPro, {colorSlotsFor} from './BroadcastPro';
import PickleballBlue, {colorSlots as pickleballBlueColorSlots} from './PickleballBlue';
import PickleballGreen, {colorSlots as pickleballGreenColorSlots} from './PickleballGreen';
import PickleballRed, {colorSlots as pickleballRedColorSlots} from './PickleballRed';
import TennisBlueScoreboard, {colorSlots as tennisBlueColorSlots} from './TennisBlueScoreboard';
import TennisPurple, {colorSlots as tennisPurpleColorSlots} from './TennisPurple';
import TennisRadialBlue, {colorSlots as tennisRadialBlueColorSlots} from './TennisRadialBlue';
import TennisDGreenScoreboard, {colorSlots as tennisDGreenColorSlots} from './TennisDGreenScoreboard';
import TennisBlueWhiteScoreboard, {colorSlots as tennisBlueWhiteColorSlots} from './TennisBlueWhiteScoreboard';
import BadmintonScoreboard1, {colorSlots as badminton1ColorSlots} from './BadmintonScoreboard1';
import BadmintonScoreboard2, {colorSlots as badminton2ColorSlots} from './BadmintonScoreboard2';
import BadmintonScoreboard3, {colorSlots as badminton3ColorSlots} from './BadmintonScoreboard3';
import BadmintonScoreboard4, {colorSlots as badminton4ColorSlots} from './BadmintonScoreboard4';
import BadmintonScoreboard5, {colorSlots as badminton5ColorSlots} from './BadmintonScoreboard5';
import BadmintonScoreboard6, {colorSlots as badminton6ColorSlots} from './BadmintonScoreboard6';
import TennisRadialColorsBlack, {colorSlots as tennisRadialColorsColorSlots} from './TennisRadialColorsBlack';

// RacketBug has no point pill (its live score is the last column), so it suits
// the rally sports only. Tennis keeps the point pill → it uses the tennis-style
// boards.
const RACKET_SPORTS = ['badminton', 'pickleball', 'tabletennis'];
const TENNIS_STYLE = ['padel', 'tennis'];
// Boards that read the generic columns model and suit every sport. Only the
// disabled Broadcast boards used this — every web board is sport-specific.
// eslint-disable-next-line no-unused-vars
const ALL_SPORTS = [...TENNIS_STYLE, ...RACKET_SPORTS];
// The web offers its three Pickleball boards to padel, pickleball and ping
// pong only (lib/games.ts) — they are not generic, so they must not appear
// for tennis or badminton the way an ALL_SPORTS board would.
const PICKLEBALL_FAMILY = ['padel', 'pickleball', 'tabletennis'];

// The six rebuilt "Badminton Scoreboard" looks — DISABLED for now (see top note).
// const BADMINTON_BOARDS = [
//   {id: 'bb-mono', name: 'Mono Dark', accent: '#2a2a31'},
//   {id: 'bb-violet', name: 'Violet', accent: '#6a5bd4'},
//   {id: 'bb-royal', name: 'Royal Blue', accent: '#2f9bff'},
//   {id: 'bb-green', name: 'Court Green', accent: '#1f8a3b'},
//   {id: 'bb-bronze', name: 'Bronze Gold', accent: '#c8a25a'},
//   {id: 'bb-teal', name: 'Teal Cream', accent: '#0f3a36'},
// ].map(b => ({
//   id: b.id,
//   name: b.name,
//   description: 'Two-row scorebug: flag, name, serve, game columns.',
//   columns: 3,
//   accent: b.accent,
//   sports: ALL_SPORTS,
//   component: BadmintonBoard,
//   props: {theme: b.id.replace('bb-', '')},
// }));

export const TEMPLATES = [
  /* ── Disabled for now (keep only the Broadcast boards). Re-enable an entry by
     uncommenting it AND its import at the top. ────────────────────────────────
  {
    id: 'racket-bug-dark',
    name: 'Bug — Dark',
    description: 'Compact scorebug, dark theme.',
    columns: 3,
    accent: '#4da3ff',
    sports: RACKET_SPORTS,
    component: RacketBug,
    props: {theme: 'dark'},
  },
  {
    id: 'racket-bug-blue',
    name: 'Bug — Blue',
    description: 'Compact scorebug, blue theme.',
    columns: 3,
    accent: '#1c6ccb',
    sports: RACKET_SPORTS,
    component: RacketBug,
    props: {theme: 'blue'},
  },
  {
    id: 'racket-bug-purple',
    name: 'Bug — Purple',
    description: 'Compact scorebug, purple theme.',
    columns: 3,
    accent: '#7c4dd6',
    sports: RACKET_SPORTS,
    component: RacketBug,
    props: {theme: 'purple'},
  },
  {
    id: 'racket-bug-green',
    name: 'Bug — Green',
    description: 'Compact scorebug, green theme.',
    columns: 3,
    accent: '#1f8a3b',
    sports: RACKET_SPORTS,
    component: RacketBug,
    props: {theme: 'green'},
  },
  {
    id: 'racket-bug-gold',
    name: 'Bug — Gold',
    description: 'Compact scorebug, gold theme.',
    columns: 3,
    accent: '#caa24a',
    sports: RACKET_SPORTS,
    component: RacketBug,
    props: {theme: 'gold'},
  },
  {
    id: 'racket-bug-cream',
    name: 'Bug — Cream',
    description: 'Compact scorebug, cream theme.',
    columns: 3,
    accent: '#0f3a26',
    sports: RACKET_SPORTS,
    component: RacketBug,
    props: {theme: 'cream'},
  },
  {
    id: 'court-blue',
    name: 'Court Blue',
    description: 'Classic blue scoreboard, two score columns.',
    columns: 2,
    accent: '#0162a2',
    sports: TENNIS_STYLE,
    component: CourtBlue,
  },
  {
    id: 'classic-dark',
    name: 'Classic Dark',
    description: 'ESPN-style ticker. Three columns: sets, games, points.',
    columns: 3,
    accent: '#FFD700',
    sports: TENNIS_STYLE,
    component: ClassicDark,
  },
  {
    id: 'broadcast-red',
    name: 'Broadcast Red',
    description: 'TV lower-third with a red brand block and LIVE badge.',
    columns: 2,
    accent: '#cc0000',
    sports: TENNIS_STYLE,
    component: BroadcastRed,
  },
  {
    id: 'club-minimal',
    name: 'Club Minimal',
    description: 'Light, friendly look with green pill accents.',
    columns: 2,
    accent: '#2e7d32',
    sports: TENNIS_STYLE,
    component: ClubMinimal,
  },
  ...BADMINTON_BOARDS,
  ──────────────────────────────────────────────────────────────────────────── */

  /* ── MOBILE-ONLY boards — DISABLED, replaced by the web's real boards ─────
     The five Broadcast boards have NO counterpart in the web app: they were
     designed for this app and exist nowhere in OBScoreboard_Frontend. The
     library now offers the ported web boards instead, so they are commented
     out below — kept for easy re-enable: uncomment the entries AND their
     imports at the top of this file.

     They were load-bearing, so switching away from them moved three things:
      - They were the only ALL_SPORTS boards. Every web board is sport-specific
        (the web tags each overlay with `games: [...]`), so no single board
        suits every sport any more. DEFAULT_TEMPLATE_ID is now only a
        last-resort fallback; the real defaults are each sport's
        `defaultScoreboardId` in features/streaming/scoring/index.js.
      - Streams saved against a `broadcast-pro-*` id still open, because
        getTemplate() falls back. LEGACY_SCOREBOARD_IDS (below) remaps them to
        the closest web board first, so such a stream keeps a sensible look
        instead of jumping to an unrelated default.
      - They were the only boards without a notice band, so the on-air banner
        (scoring/notice.js) now appears on every active board.

  {
    id: 'broadcast-pro-dark',
    name: 'Broadcast Pro',
    description: 'Two-row board: gradient cells, stadium total, serve dot.',
    columns: 3,
    accent: '#1B1B1B',
    sports: ALL_SPORTS,
    component: BroadcastDark,
    ...darkColorSlots,
  },
  {
    id: 'broadcast-pro-violet',
    name: 'Broadcast Violet',
    description: 'Two-row purple board: cells, arrow serve, divided total.',
    columns: 3,
    accent: '#7360DF',
    sports: ALL_SPORTS,
    component: BroadcastViolet,
    ...violetColorSlots,
  },
  {
    id: 'broadcast-pro-green',
    name: 'Broadcast Green',
    description: 'Green cells on white, accent stripe, arrow serve.',
    columns: 3,
    accent: '#005E00',
    sports: ALL_SPORTS,
    component: BroadcastPro,
    props: {theme: 'green'},
    ...colorSlotsFor('green'),
  },
  {
    id: 'broadcast-pro-bronze',
    name: 'Broadcast Bronze',
    description: 'Bronze/green rows, gold chips and framed total.',
    columns: 3,
    accent: '#c8a25a',
    sports: ALL_SPORTS,
    component: BroadcastPro,
    props: {theme: 'bronze'},
    ...colorSlotsFor('bronze'),
  },
  {
    id: 'broadcast-pro-teal',
    name: 'Broadcast Teal',
    description: 'Cream-bordered teal board, pills and circular total.',
    columns: 3,
    accent: '#093336',
    sports: ALL_SPORTS,
    component: BroadcastPro,
    props: {theme: 'teal'},
    ...colorSlotsFor('teal'),
  },
     ──────────────────────────────────────────────────────────────────────── */

  /* ── The web's three Pickleball boards, hand-drawn so each of the web's
     twelve colour ROLES is independently editable. Rendering the exported art
     instead (as this used to) could only expose the handful of distinct
     colours present in the SVG, so recolouring one role moved the others. ─── */
  {
    id: 'snow-blue-tier',
    name: 'Snow Blue Tier',
    description: 'Blue bug, white score cells, serve dot.',
    columns: 2,
    accent: '#0062a2',
    sports: PICKLEBALL_FAMILY,
    component: PickleballBlue,
    ...pickleballBlueColorSlots,
  },
  {
    id: 'aqua-slate',
    name: 'Aqua Slate',
    description: 'Solid teal bug, lime serve accent.',
    columns: 2,
    accent: '#117980',
    sports: PICKLEBALL_FAMILY,
    component: PickleballGreen,
    ...pickleballGreenColorSlots,
  },
  {
    id: 'red-classic',
    name: 'Red Classic',
    description: 'Black bug with red points cell and arrow serve.',
    columns: 2,
    accent: '#ed1c24',
    sports: PICKLEBALL_FAMILY,
    component: PickleballRed,
    ...pickleballRedColorSlots,
  },
  /* ── Ports of the web's own sport scoreboards. Geometry and colour slots are
     lifted from lib/_svgs + lib/games.ts so mobile matches the web output. ── */
  {
    id: 'tennis-blue',
    name: 'Blue Whale',
    description: 'Navy rail, white name rows, sets/games/points columns.',
    columns: 3,
    accent: '#3065c1',
    // The web tags this one tennis-only.
    sports: ['tennis'],
    component: TennisBlueScoreboard,
    ...tennisBlueColorSlots,
  },
  {
    id: 'tennis-purple',
    name: 'Velvet Grid',
    description: 'Purple gradient rows, red games column, arrow serve.',
    columns: 3,
    accent: '#772675',
    sports: ['tennis'],
    component: TennisPurple,
    ...tennisPurpleColorSlots,
  },
  {
    id: 'tennis-radial-blue',
    name: 'Radial Skyfall',
    description: 'Teal-to-indigo gradient rows, aqua games column, arrow serve.',
    columns: 3,
    accent: '#3fcdd5',
    sports: ['tennis'],
    component: TennisRadialBlue,
    ...tennisRadialBlueColorSlots,
  },
  {
    id: 'tennis-d-green',
    name: 'Aqua Slate',
    description: 'Deep teal rows, lime points, wide broadcast bar.',
    columns: 3,
    accent: '#0c7880',
    sports: ['tennis'],
    component: TennisDGreenScoreboard,
    ...tennisDGreenColorSlots,
  },
  {
    id: 'tennis-blue-white',
    name: 'Snow Blue Tier',
    description: 'Light plate with rounded blue cells and a notice pill.',
    columns: 3,
    accent: '#0062a2',
    sports: ['tennis'],
    component: TennisBlueWhiteScoreboard,
    ...tennisBlueWhiteColorSlots,
  },
  {
    id: 'badminton-1',
    name: 'Carbon Capsule',
    description: 'Dark two-row panel, per-game columns, rounded rally capsule.',
    columns: 3,
    accent: '#1B1B1B',
    sports: ['badminton'],
    component: BadmintonScoreboard1,
    ...badminton1ColorSlots,
  },
  {
    id: 'badminton-2',
    name: 'Orchid Court',
    description: 'Violet rows, per-game boxes, right rally panel.',
    columns: 3,
    accent: '#7360df',
    sports: ['badminton'],
    component: BadmintonScoreboard2,
    ...badminton2ColorSlots,
  },
  {
    id: 'badminton-3',
    name: 'Sapphire Flight',
    description: 'Navy gradient rows, blue boxes, shuttlecock serve mark.',
    columns: 3,
    accent: '#3a9aff',
    sports: ['badminton'],
    component: BadmintonScoreboard3,
    ...badminton3ColorSlots,
  },
  {
    id: 'badminton-4',
    name: 'Pavilion Arrow',
    description: 'Light plate, white rows, green boxes and accent bar.',
    columns: 3,
    accent: '#005e00',
    sports: ['badminton'],
    component: BadmintonScoreboard4,
    ...badminton4ColorSlots,
  },
  {
    id: 'badminton-6',
    name: 'Laurel Medal',
    description: 'Rounded teal pill, cream score pills, circular rally badge.',
    columns: 3,
    accent: '#fff4b7',
    sports: ['badminton'],
    component: BadmintonScoreboard6,
    ...badminton6ColorSlots,
  },
  {
    id: 'badminton-5',
    name: 'Bronze Heritage',
    description: 'Copper and green gradient rows with hexagonal score cells.',
    columns: 3,
    accent: '#d5b67d',
    sports: ['badminton'],
    component: BadmintonScoreboard5,
    ...badminton5ColorSlots,
  },
  {
    id: 'tennis-radial-colors-black',
    name: 'Radial Black',
    description: 'Black bar lit by colour blobs, circular set badges.',
    columns: 3,
    accent: '#ff0099',
    sports: ['tennis'],
    component: TennisRadialColorsBlack,
    ...tennisRadialColorsColorSlots,
  },
];

/**
 * Last-resort board, used only when a lookup fails and the sport is unknown.
 *
 * This is NOT the board a new stream gets — every web board is sport-specific,
 * so there is no one board that suits all five sports. The real defaults are
 * each sport's `defaultScoreboardId` in features/streaming/scoring/index.js.
 * Snow Blue Tier is the pick here because it covers the padel family, which is
 * this app's primary sport.
 */
export const DEFAULT_TEMPLATE_ID = 'snow-blue-tier';

/**
 * Boards that existed before the library moved to the web's real scoreboards.
 * A stream saved against one of these still loads; without the remap it would
 * fall through to DEFAULT_TEMPLATE_ID regardless of sport, so a tennis stream
 * saved on Broadcast Violet would silently open on a padel-family board.
 *
 * Mapped to the closest ACTIVE web board by look, per sport where it matters.
 * Kept indefinitely — these ids are persisted in `templates.scoreboard_id` and
 * inside `templates.overlays`, so there is no point at which they stop
 * appearing in real data.
 */
export const LEGACY_SCOREBOARD_IDS = {
  'broadcast-pro-dark': {
    tennis: 'tennis-radial-colors-black',
    badminton: 'badminton-1',
    default: 'snow-blue-tier',
  },
  'broadcast-pro-violet': {
    tennis: 'tennis-purple',
    badminton: 'badminton-2',
    default: 'snow-blue-tier',
  },
  'broadcast-pro-green': {
    tennis: 'tennis-d-green',
    badminton: 'badminton-6',
    default: 'aqua-slate',
  },
  'broadcast-pro-bronze': {
    tennis: 'tennis-purple',
    badminton: 'badminton-5',
    default: 'red-classic',
  },
  'broadcast-pro-teal': {
    tennis: 'tennis-d-green',
    badminton: 'badminton-3',
    default: 'aqua-slate',
  },
};

/**
 * Resolve a possibly-legacy scoreboard id to one that still exists.
 * Returns the id unchanged when it is already active, so it is safe to call on
 * every load.
 */
export function migrateScoreboardId(id, sport) {
  const legacy = LEGACY_SCOREBOARD_IDS[id];
  if (!legacy) return id;
  return legacy[sport] || legacy.default;
}

export function getTemplate(id) {
  return (
    TEMPLATES.find(t => t.id === id) ||
    TEMPLATES.find(t => t.id === DEFAULT_TEMPLATE_ID) ||
    TEMPLATES[0]
  );
}

// Templates offered for a given sport (falls back to all if sport unknown).
export function templatesForSport(sport) {
  if (!sport) return TEMPLATES;
  const list = TEMPLATES.filter(t => t.sports?.includes(sport));
  return list.length ? list : TEMPLATES;
}
