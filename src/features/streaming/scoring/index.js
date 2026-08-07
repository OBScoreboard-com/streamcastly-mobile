/**
 * Sport registry — maps a sport id to its scoring engine, default config, and
 * display metadata. All engines expose the same contract (createInitialState,
 * defaultConfig, displayPoints, awardPoint, getMatchEvent, getCriticalPoint),
 * so the `useMatchScore` hook and the scoreboard components stay sport-neutral.
 *
 * To add a sport: pick an engine (tennisStyle | rallyPoint), add an entry with
 * its config + meta, and (optionally) a sport-specific scoreboard in
 * components/scoreboards.
 */
import * as tennisStyle from './tennisStyle';
import * as rallyPoint from './rallyPoint';

// currentField: which state field holds the *in-progress* column value shown in
//   the last scoreboard column — 'games' for tennis-style (games in the current
//   set) vs 'points' for rally-point (points in the current game).
// hasPointsPill: tennis-style shows a separate current-game point pill
//   (15/30/40/Ad); rally-point's live score already is the last column.
/**
 * `defaultScoreboardId` is the board a new stream of that sport gets, and the
 * seed for a fresh overlay stack. Every one is a PORTED WEB BOARD — the web
 * tags each scoreboard with the games it suits, so unlike the retired
 * Broadcast boards there is no single board that covers all five sports and
 * each sport must name its own.
 */
export const SPORTS = {
  padel: {
    label: 'Padel',
    glyph: 'padel',
    engine: tennisStyle,
    // `goldenPoint` is kept alongside `pointMode` because the templates table
    // still mirrors it into the legacy `golden_point` column.
    config: {pointMode: 'standard', goldenPoint: false, setsToWin: 2, firstToGames: 6, tiebreakTo: 7},
    currentField: 'games',
    hasPointsPill: true,
    columnLabel: 'Set',
    defaultScoreboardId: 'snow-blue-tier',
  },
  tennis: {
    label: 'Tennis',
    glyph: 'tennis',
    engine: tennisStyle,
    // Tennis has no golden/star point — the mode picker is padel-only, but the
    // engine defaults to 'standard' anyway so the shape stays uniform.
    config: {pointMode: 'standard', goldenPoint: false, setsToWin: 2, firstToGames: 6, tiebreakTo: 7},
    currentField: 'games',
    hasPointsPill: true,
    columnLabel: 'Set',
    defaultScoreboardId: 'tennis-blue',
  },
  badminton: {
    label: 'Badminton',
    glyph: 'badminton',
    engine: rallyPoint,
    // BWF cap sits 9 points past the target (21 → 30, 11 → 20), so it follows
    // pointsToWin instead of being pinned at 30.
    config: {pointsToWin: 21, winBy: 2, capOffset: 9, gamesToWin: 2, serveMode: 'rally'},
    currentField: 'points',
    hasPointsPill: false,
    columnLabel: 'Game',
    defaultScoreboardId: 'badminton-1',
  },
  pickleball: {
    label: 'Pickleball',
    glyph: 'pickleball',
    engine: rallyPoint,
    // `countDecidingGame: false` matches the web, which ends a pickleball match
    // without adding the deciding game to the tally (a 2-0 win reads 1-0). See
    // rallyPoint.finalizeGame.
    config: {
      pointsToWin: 11,
      winBy: 2,
      cap: null,
      gamesToWin: 2,
      serveMode: 'rally',
      countDecidingGame: false,
    },
    currentField: 'points',
    hasPointsPill: false,
    columnLabel: 'Game',
    defaultScoreboardId: 'snow-blue-tier',
  },
  tabletennis: {
    label: 'Table Tennis',
    glyph: 'tabletennis',
    engine: rallyPoint,
    config: {
      pointsToWin: 11,
      winBy: 2,
      cap: null,
      // Best-of-5 (first to 3), matching the web's ping-pong default.
      gamesToWin: 3,
      serveMode: 'alternate',
      serveEvery: 2,
    },
    currentField: 'points',
    hasPointsPill: false,
    columnLabel: 'Game',
    defaultScoreboardId: 'snow-blue-tier',
  },
};

export const DEFAULT_SPORT = 'padel';

export const SPORT_LIST = Object.entries(SPORTS).map(([id, v]) => ({id, ...v}));

export function getSport(id) {
  return SPORTS[id] || SPORTS[DEFAULT_SPORT];
}

/**
 * Every engine config key a stream can persist. Kept in one place so adding a
 * rule knob doesn't mean editing the same conditional-spread block in
 * StreamScreen and StreamPreviewScreen (they used to drift).
 */
const CONFIG_KEYS = [
  'pointMode',
  'goldenPoint',
  'setsToWin',
  'firstToGames',
  'tiebreak',
  'tiebreakTo',
  'pointsToWin',
  'gamesToWin',
  'initialServer',
];

/**
 * The match-format controls a sport offers, mirroring the web's per-sport
 * settings panels (lib/_settings/<sport>.tsx).
 *
 * Mobile previously offered two controls for every sport: a two-way
 * Advantage/Golden switch and Best of N. That left real gaps —
 *   • padel's STAR point mode was unreachable, though the engine scores it;
 *   • "First To Points" (set length, or points per game for the rally sports)
 *     could not be changed at all;
 *   • tennis could not be switched between a tiebreak set and an advantage set;
 *   • the tiebreak length was fixed at 7.
 *
 * Each entry is {key, label, options:[{label, value}]} over the SAME config
 * keys the engines already read, so nothing new needed a migration.
 */
const FORMAT_CONTROLS = {
  padel: [
    {key: 'firstToGames', label: 'First To Points', options: [4, 6, 8, 9]},
    {key: 'pointMode', label: 'Point Mode', options: ['standard', 'golden', 'star']},
    {key: 'tiebreakTo', label: 'Tiebreak Points Game', options: [5, 7, 10]},
  ],
  tennis: [
    {key: 'firstToGames', label: 'First To Points', options: [4, 6, 8, 9]},
    {key: 'tiebreak', label: 'Set Decider', options: [true, false]},
    {key: 'tiebreakTo', label: 'Tiebreak Points Game', options: [5, 7, 10]},
  ],
  badminton: [{key: 'pointsToWin', label: 'First To Points', options: [11, 15, 21]}],
  pickleball: [{key: 'pointsToWin', label: 'First To Points', options: [11, 15, 21]}],
  tabletennis: [{key: 'pointsToWin', label: 'First To Points', options: [11, 21]}],
};

const OPTION_LABEL = {
  pointMode: {standard: 'Standard', golden: 'Golden', star: 'Star'},
  tiebreak: {true: 'Tiebreak Game', false: 'Advantage Game'},
};

/**
 * Controls to render for a sport, each option carrying its display label.
 * "Best of" is not here — every sport has it, and it routes through
 * `matchLengthKey`, so the editor renders it separately.
 */
export function formatControls(sportId) {
  return (FORMAT_CONTROLS[sportId] || []).map(c => ({
    ...c,
    options: c.options.map(value => ({
      value,
      label: OPTION_LABEL[c.key]?.[String(value)] ?? String(value),
    })),
  }));
}

/** The value a control currently holds, falling back to the sport default. */
export function formatValue(sportId, config, key) {
  const meta = getSport(sportId);
  const resolved = meta.engine.defaultConfig({...meta.config, ...(config || {})});
  return resolved[key];
}

/**
 * The config key that carries MATCH LENGTH for a sport.
 *
 * Tennis-style sports win the match in SETS (`setsToWin`); rally sports win it
 * in GAMES (`gamesToWin`). Both mean "best of 2N-1" — the web calls the control
 * "Best Of Games" for every sport and stores it as `bestOfGames`.
 */
export function matchLengthKey(sportId) {
  return getSport(sportId).engine === rallyPoint ? 'gamesToWin' : 'setsToWin';
}

/**
 * Build the `useMatchScore` config overrides from a stream's route params.
 * `scoringConfig` is the current source of truth; the flat `goldenPoint` /
 * `setsToWin` params are the legacy quick-start form and only apply when
 * scoring_config has nothing to say. Keys the stream never set are omitted so
 * the sport's own defaults win.
 *
 * `sport` matters for match length. The editor's "Best of" writes the flat
 * `setsToWin`, which only the tennis-style engines read — so choosing Best of 5
 * for badminton, pickleball or table tennis silently left them on their default
 * length. Passing the sport routes that number to whichever key the sport's
 * engine actually reads.
 */
export function scoringOverrides({scoringConfig, goldenPoint, setsToWin} = {}, sport) {
  const out = {};
  for (const key of CONFIG_KEYS) {
    if (scoringConfig?.[key] !== undefined) out[key] = scoringConfig[key];
  }
  if (out.pointMode === undefined && out.goldenPoint === undefined && goldenPoint !== undefined) {
    out.goldenPoint = !!goldenPoint;
  }

  const lengthKey = sport ? matchLengthKey(sport) : 'setsToWin';
  // A stream that stored the other sport's key (saved before this routing, or
  // after a sport change) still counts: fall back to it rather than ignoring it.
  const stored = out[lengthKey] ?? scoringConfig?.setsToWin ?? scoringConfig?.gamesToWin;
  const chosen = stored ?? setsToWin;
  if (chosen !== undefined) out[lengthKey] = chosen;
  return out;
}

/**
 * Normalize an engine state into a sport-neutral board model the scoreboards
 * consume:
 *   {
 *     columns: [{a, b, current?}]   set/game scores; last entry is in-progress
 *     points:  {pointsA, pointsB} | null   current-game point pill (tennis only)
 *     won:     {a, b}              match units (sets/games) won
 *     servingTeam, matchOver, winner
 *   }
 */
export function toBoard(sportId, state, config) {
  const meta = getSport(sportId);
  const display = meta.engine.displayPoints(state, config);
  const currentA = meta.currentField === 'games' ? state.gamesA : state.pointsA;
  const currentB = meta.currentField === 'games' ? state.gamesB : state.pointsB;
  const columns = [
    ...(state.setHistory || []).map(s => ({a: s.gamesA, b: s.gamesB})),
    {a: currentA, b: currentB, current: true},
  ];
  return {
    columns,
    points: meta.hasPointsPill ? display : null,
    won: {a: state.setsA, b: state.setsB},
    // Best-of length of the match. Boards that reserve a column per possible
    // game (the badminton designs) size themselves from this, so the overlay
    // doesn't shrink and re-fit every time a game completes.
    bestOf: bestOfFor(meta, config),
    servingTeam: state.servingTeam,
    matchOver: state.matchOver,
    winner: state.winner,
  };
}

/** best-of N from whichever "units to win" key the sport's engine uses. */
function bestOfFor(meta, config) {
  const toWin =
    meta.currentField === 'games'
      ? config?.setsToWin ?? meta.config?.setsToWin ?? 2
      : config?.gamesToWin ?? meta.config?.gamesToWin ?? 2;
  return Math.max(1, toWin * 2 - 1);
}
