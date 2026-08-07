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
 *   capOffset     how far past `pointsToWin` the hard ceiling sits (BWF: 9, so
 *                 a 21-point game caps at 30 and an 11-point one at 20). null =
 *                 no cap. Derived rather than fixed so changing pointsToWin in
 *                 the config editor moves the cap with it — matching the web's
 *                 `winCap = firstToPoints + 9`.
 *   cap           explicit ceiling that overrides capOffset when set (pass null
 *                 to force "no cap" for a sport that has none).
 *   gamesToWin    games needed to win the match (best-of-3 → 2, best-of-5 → 3)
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
    // Web-parity flag behind the alternate opening serve (see finalizeGame).
    openingServeFlag: false,
    matchOver: false,
    winner: null,
  };
}

export function defaultConfig(overrides = {}) {
  return {
    pointsToWin: 21,
    winBy: 2,
    // No fixed `cap` here — it is derived from capOffset so it tracks
    // pointsToWin. An explicit `cap` in overrides still wins (see resolveCap).
    capOffset: 9,
    gamesToWin: 2,
    serveMode: 'rally',
    serveEvery: 2,
    initialServer: TEAM.A,
    ...overrides,
  };
}

/**
 * The hard ceiling for the current config. An explicit `cap` always wins —
 * including an explicit `null`, which is how a sport declares it has no cap —
 * otherwise it is derived from `capOffset`.
 */
export function resolveCap(config) {
  if (config.cap !== undefined) return config.cap;
  if (config.capOffset == null) return null;
  return config.pointsToWin + config.capOffset;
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
  const cap = resolveCap(config);
  if (cap && winnerPts >= cap) return true;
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
    // `countDecidingGame: false` — WEB PARITY, pickleball only.
    //
    // The web does not add the match-winning game to the games-won tally: its
    // guard is `legs[side] + 2 < bestOfGames - legs[side]`, which is already
    // false by the deciding game, so it ends the match with the count one short
    // (a 2-0 win reads 1-0). Its own source calls this "store parity".
    //
    // Reproduced deliberately so mobile and the web show the same number during
    // a broadcast. The match still ENDS on the same point and with the same
    // winner — only the tally differs — so this cannot strand a match the way
    // the equivalent padel quirk would.
    const counts = config.countDecidingGame !== false;
    // The web flips the opening serve BEFORE its match-over check, so even the
    // match-winning game advances it. Mobile left it on the old side, which
    // showed a different serve indicator on the final point.
    const endFlag = !(state.openingServeFlag ?? false);
    const endBase = config.initialServer ?? TEAM.A;
    const alternates = config.serveMode === 'alternate';
    return {
      ...state,
      pointsA: finalA,
      pointsB: finalB,
      setsA: counts ? setsA : state.setsA,
      setsB: counts ? setsB : state.setsB,
      setHistory,
      ...(alternates
        ? {
            openingServeFlag: endFlag,
            servingTeam: endFlag ? endBase : otherTeam(endBase),
          }
        : null),
      matchOver: true,
      // Taken from the winner of the point, not from the tally, because the
      // tally is deliberately short in the not-counted case.
      winner: winningTeam,
    };
  }

  // Who opens the next game depends on the serve model, not on who won:
  //  - 'rally' (badminton, pickleball): the winner of the game serves first.
  //  - 'alternate' (table tennis): the opening serve alternates game to game.
  //
  // WEB PARITY on the alternate model: the web flips a flag that starts FALSE
  // while the actual first server is player 1, so its first flip lands back on
  // the same side — games 1 and 2 share an opener and only then does it
  // alternate (A, A, B, A, B …). Mirrored here with the same flag rather than
  // by flipping `initialServer`, which alternated from game 2 (A, B, A, B …)
  // and put the serve indicator on the wrong side for the rest of the match.
  const flag = !(state.openingServeFlag ?? false);
  const base = config.initialServer ?? TEAM.A;
  const nextInitialServer =
    config.serveMode === 'alternate'
      ? (flag ? base : otherTeam(base))
      : winningTeam;

  const next = {
    ...state,
    pointsA: 0,
    pointsB: 0,
    setsA,
    setsB,
    setHistory,
    openingServeFlag: flag,
    initialServer: nextInitialServer,
    servingTeam: nextInitialServer,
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
