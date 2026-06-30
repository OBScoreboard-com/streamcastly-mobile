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
import CourtBlue from './CourtBlue';
import ClassicDark from './ClassicDark';
import BroadcastRed from './BroadcastRed';
import ClubMinimal from './ClubMinimal';
import RacketBug from './RacketBug';
import BadmintonBoard from './BadmintonBoard';
import BroadcastDark from './BroadcastDark';
import BroadcastViolet from './BroadcastViolet';
import BroadcastPro from './BroadcastPro';
import TierBoard from './TierBoard';

// RacketBug has no point pill (its live score is the last column), so it suits
// the rally sports only. Tennis keeps the point pill → it uses the tennis-style
// boards.
const RACKET_SPORTS = ['badminton', 'pickleball', 'tabletennis'];
const TENNIS_STYLE = ['padel', 'tennis'];
// Boards that read the generic columns model and suit every sport.
const ALL_SPORTS = [...TENNIS_STYLE, ...RACKET_SPORTS];

// The six rebuilt "Badminton Scoreboard" looks — one BadmintonBoard component,
// six colourways. Offered for every sport (columns come from toBoard).
const BADMINTON_BOARDS = [
  {id: 'bb-mono', name: 'Mono Dark', accent: '#2a2a31'},
  {id: 'bb-violet', name: 'Violet', accent: '#6a5bd4'},
  {id: 'bb-royal', name: 'Royal Blue', accent: '#2f9bff'},
  {id: 'bb-green', name: 'Court Green', accent: '#1f8a3b'},
  {id: 'bb-bronze', name: 'Bronze Gold', accent: '#c8a25a'},
  {id: 'bb-teal', name: 'Teal Cream', accent: '#0f3a36'},
].map(b => ({
  id: b.id,
  name: b.name,
  description: 'Two-row scorebug: flag, name, serve, game columns.',
  columns: 3,
  accent: b.accent,
  sports: ALL_SPORTS,
  component: BadmintonBoard,
  props: {theme: b.id.replace('bb-', '')},
}));

export const TEMPLATES = [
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
  {
    id: 'broadcast-pro-dark',
    name: 'Broadcast Pro',
    description: 'Two-row board: gradient cells, stadium total, serve dot.',
    columns: 3,
    accent: '#1B1B1B',
    sports: ALL_SPORTS,
    component: BroadcastDark,
  },
  {
    id: 'broadcast-pro-violet',
    name: 'Broadcast Violet',
    description: 'Two-row purple board: cells, arrow serve, divided total.',
    columns: 3,
    accent: '#7360DF',
    sports: ALL_SPORTS,
    component: BroadcastViolet,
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
  },

  // Live rebuilds of the three web "tier" bugs — compact two-row board with
  // flag, serve mark and highlighted points, slide-in + sheen intro.
  {
    id: 'snow-blue-tier',
    name: 'Snow Blue Tier',
    description: 'Compact blue bug, white score cells, serve dot.',
    columns: 2,
    accent: '#0062a2',
    sports: ALL_SPORTS,
    component: TierBoard,
    props: {theme: 'blue-tier'},
  },
  {
    id: 'aqua-slate',
    name: 'Aqua Slate',
    description: 'Solid teal bug, inline scores, lime serve accent.',
    columns: 2,
    accent: '#117980',
    sports: ALL_SPORTS,
    component: TierBoard,
    props: {theme: 'aqua-slate'},
  },
  {
    id: 'red-classic',
    name: 'Red Classic',
    description: 'Black bug with red points cell and arrow serve.',
    columns: 2,
    accent: '#ed1c24',
    sports: ALL_SPORTS,
    component: TierBoard,
    props: {theme: 'red-classic'},
  },
];

export const DEFAULT_TEMPLATE_ID = 'court-blue';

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
