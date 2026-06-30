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
export const SPORTS = {
  padel: {
    label: 'Padel',
    glyph: 'padel',
    engine: tennisStyle,
    config: {goldenPoint: false, setsToWin: 2},
    currentField: 'games',
    hasPointsPill: true,
    columnLabel: 'Set',
    defaultScoreboardId: 'broadcast-pro-dark',
  },
  tennis: {
    label: 'Tennis',
    glyph: 'tennis',
    engine: tennisStyle,
    config: {goldenPoint: false, setsToWin: 2},
    currentField: 'games',
    hasPointsPill: true,
    columnLabel: 'Set',
    defaultScoreboardId: 'broadcast-pro-dark',
  },
  badminton: {
    label: 'Badminton',
    glyph: 'badminton',
    engine: rallyPoint,
    config: {pointsToWin: 21, winBy: 2, cap: 30, gamesToWin: 2, serveMode: 'rally'},
    currentField: 'points',
    hasPointsPill: false,
    columnLabel: 'Game',
    defaultScoreboardId: 'broadcast-pro-dark',
  },
  pickleball: {
    label: 'Pickleball',
    glyph: 'pickleball',
    engine: rallyPoint,
    config: {pointsToWin: 11, winBy: 2, cap: null, gamesToWin: 2, serveMode: 'rally'},
    currentField: 'points',
    hasPointsPill: false,
    columnLabel: 'Game',
    defaultScoreboardId: 'broadcast-pro-dark',
  },
  tabletennis: {
    label: 'Table Tennis',
    glyph: 'tabletennis',
    engine: rallyPoint,
    config: {
      pointsToWin: 11,
      winBy: 2,
      cap: null,
      gamesToWin: 4,
      serveMode: 'alternate',
      serveEvery: 2,
    },
    currentField: 'points',
    hasPointsPill: false,
    columnLabel: 'Game',
    defaultScoreboardId: 'broadcast-pro-dark',
  },
};

export const DEFAULT_SPORT = 'padel';

export const SPORT_LIST = Object.entries(SPORTS).map(([id, v]) => ({id, ...v}));

export function getSport(id) {
  return SPORTS[id] || SPORTS[DEFAULT_SPORT];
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
    servingTeam: state.servingTeam,
    matchOver: state.matchOver,
    winner: state.winner,
  };
}
