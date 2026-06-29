/**
 * Rally-point scoring engine — pure functions over an immutable state object.
 *
 * Drives the "first to N, win by 2" racket sports: badminton (21, cap 30),
 * pickleball (11), table tennis / ping-pong (11). A match is best-of-N *games*;
 * each game is a race to `pointsToWin`. This mirrors the contract of the
 * tennis-style engine (`padel.js`) so both can sit behind the same hook and
 * scoreboard registry — see `scoring/index.js`.
 *
 * State shape (do not mutate — always return new objects):
 *   {
 *     pointsA, pointsB     points in the current game
 *     gamesA, gamesB       always 0 — there is no "games within a set" tier
 *                          here; kept so the state shape matches padel's.
 *     setsA, setsB         games (match units) won
 *     setHistory           [{ gamesA, gamesB }] final point scores of finished
 *                          games (keys named gamesA/gamesB for a uniform column
 *                          shape across engines — see toColumns/index.js)
 *     servingTeam          'A' | 'B'
 *     initialServer        who served the very first point of the match
 *     matchOver, winner
 *   }
 *
 * Config (defaultConfig):
 *   pointsToWin   race target per game (21 / 11)
 *   winBy         winning margin (2)
 *   cap           hard ceiling that ends a game regardless of margin (30 for
 *                 badminton; null = no cap)
 *   gamesToWin    games needed to win the match (best-of-3 → 2, best-of-7 → 4)
 *   serveMode     'rally'     server = winner of the last rally (badminton,
 *                             pickleball singles)
 *                 'alternate' serve switches every `serveEvery` points, then
 *                             every point once both reach pointsToWin-1 (table
 *                             tennis)
 *   serveEvery    points per server in 'alternate' mode (2)
 *   initialServer 'A' | 'B'
 */

export const TEAM = {A: 'A', B: 'B'};

export function createInitialState(config = {}) {
  const initialServer = config.initialServer || TEAM.A;
  return {
    pointsA: 0,
    pointsB: 0,
    gamesA: 0,
    gamesB: 0,
    setsA: 0,
    setsB: 0,
    setHistory: [],
    inTiebreak: false,
    servingTeam: initialServer,
    initialServer,
    matchOver: false,
    winner: null,
  };
}

export function defaultConfig(overrides = {}) {
  return {
    pointsToWin: 21,
    winBy: 2,
    cap: 30,
    gamesToWin: 2,
    serveMode: 'rally',
    serveEvery: 2,
    initialServer: TEAM.A,
    ...overrides,
  };
}

export function displayPoints(state) {
  return {
    pointsA: String(state.pointsA),
    pointsB: String(state.pointsB),
  };
}

function otherTeam(team) {
  return team === TEAM.A ? TEAM.B : TEAM.A;
}

function gameWon(winnerPts, loserPts, config) {
  if (config.cap && winnerPts >= config.cap) return true;
  return winnerPts >= config.pointsToWin && winnerPts - loserPts >= config.winBy;
}

/**
 * Server for the next point under 'alternate' rotation. Switches every
 * `serveEvery` points until both sides reach pointsToWin-1 (deuce), after
 * which it switches every point.
 */
function alternateServer(state, config) {
  const {initialServer, serveEvery, pointsToWin} = {
    ...config,
    initialServer: state.initialServer,
  };
  const deuceThreshold = pointsToWin - 1;
  const total = state.pointsA + state.pointsB;
  const inDeuce = state.pointsA >= deuceThreshold && state.pointsB >= deuceThreshold;
  let swaps;
  if (!inDeuce) {
    swaps = Math.floor(total / serveEvery);
  } else {
    const preDeucePoints = deuceThreshold * 2;
    swaps = Math.floor(preDeucePoints / serveEvery) + (total - preDeucePoints);
  }
  return swaps % 2 === 0 ? initialServer : otherTeam(initialServer);
}

export function awardPoint(state, team, config = defaultConfig()) {
  if (state.matchOver) return state;
  if (team !== TEAM.A && team !== TEAM.B) return state;

  const isA = team === TEAM.A;
  const pointsA = state.pointsA + (isA ? 1 : 0);
  const pointsB = state.pointsB + (isA ? 0 : 1);

  const winnerPts = isA ? pointsA : pointsB;
  const loserPts = isA ? pointsB : pointsA;

  if (gameWon(winnerPts, loserPts, config)) {
    return finalizeGame(state, team, pointsA, pointsB, config);
  }

  const next = {...state, pointsA, pointsB};
  next.servingTeam =
    config.serveMode === 'alternate' ? alternateServer(next, config) : team;
  return next;
}

function finalizeGame(state, winningTeam, finalA, finalB, config) {
  const setsA = state.setsA + (winningTeam === TEAM.A ? 1 : 0);
  const setsB = state.setsB + (winningTeam === TEAM.B ? 1 : 0);
  const setHistory = [...state.setHistory, {gamesA: finalA, gamesB: finalB}];

  if (setsA >= config.gamesToWin || setsB >= config.gamesToWin) {
    return {
      ...state,
      pointsA: finalA,
      pointsB: finalB,
      setsA,
      setsB,
      setHistory,
      matchOver: true,
      winner: setsA >= config.gamesToWin ? TEAM.A : TEAM.B,
    };
  }

  // Next game: winner of the game serves first; alternate mode falls back to
  // the new server below.
  const next = {
    ...state,
    pointsA: 0,
    pointsB: 0,
    setsA,
    setsB,
    setHistory,
    initialServer: winningTeam,
    servingTeam: winningTeam,
  };
  if (config.serveMode === 'alternate') {
    next.servingTeam = alternateServer(next, config);
  }
  return next;
}

// ── Scoring-event derivation (UI feedback) ───────────────────────────────
// Mirrors padel.getMatchEvent. There is no game-within-set tier here, so a
// completed game surfaces as a 'set' event and the match as 'match'.
export function getMatchEvent(prev, next) {
  if (!prev || !next || prev === next) return null;
  if (!prev.matchOver && next.matchOver) {
    return {type: 'match', team: next.winner};
  }
  const prevSets = prev.setsA + prev.setsB;
  const nextSets = next.setsA + next.setsB;
  if (nextSets > prevSets) {
    return {type: 'set', team: next.setsA > prev.setsA ? TEAM.A : TEAM.B};
  }
  return null;
}

export function getCriticalPoint(state, config = defaultConfig()) {
  if (!state || state.matchOver) return null;
  const cfg = defaultConfig(config);
  const afterA = awardPoint(state, TEAM.A, cfg);
  const afterB = awardPoint(state, TEAM.B, cfg);

  if (afterA.matchOver && afterA.winner === TEAM.A) return {type: 'matchPoint', team: TEAM.A};
  if (afterB.matchOver && afterB.winner === TEAM.B) return {type: 'matchPoint', team: TEAM.B};
  if (afterA.setsA > state.setsA) return {type: 'setPoint', team: TEAM.A};
  if (afterB.setsB > state.setsB) return {type: 'setPoint', team: TEAM.B};
  return null;
}
