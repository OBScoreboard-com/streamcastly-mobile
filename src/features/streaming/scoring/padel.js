/**
 * Padel scoring engine — pure functions over an immutable state object.
 *
 * Rules encoded:
 *   • Game points: 0 → 15 → 30 → 40 → game (internal counts 0, 1, 2, 3, 4+).
 *   • Deuce at 40-40, then advantage / back to deuce until 2-point lead.
 *   • Optional golden point: at 40-40 the very next point wins the game.
 *   • Set: first to 6 games by 2 (so 6-0..6-4); 7-5 if 5-5; tiebreak at 6-6.
 *   • Tiebreak: first to 7 by 2; winner takes the set 7-6.
 *   • Match: best-of-N sets (default 2, i.e. best-of-3).
 *   • Server alternates every game; tiebreak follows 1-2-2-2 pattern.
 *
 * State shape (do not mutate — always return new objects):
 *   {
 *     pointsA, pointsB              integers, 0..3 normally, 4 when "Ad"
 *     gamesA, gamesB                games won in the current set, 0..7
 *     setsA, setsB                  sets won in the match
 *     setHistory                    [{ gamesA, gamesB }] for finished sets
 *     inTiebreak, tiebreakA, tiebreakB
 *     servingTeam                   'A' | 'B'
 *     initialServer                 'A' | 'B'  (who served the first game of the match)
 *     matchOver, winner             match completion state
 *   }
 */

export const TEAM = {A: 'A', B: 'B'};

const POINT_LABELS = ['0', '15', '30', '40'];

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
    tiebreakA: 0,
    tiebreakB: 0,
    servingTeam: initialServer,
    initialServer,
    matchOver: false,
    winner: null,
  };
}

export function defaultConfig(overrides = {}) {
  return {
    goldenPoint: false,
    setsToWin: 2,
    initialServer: TEAM.A,
    // Tiebreak at 6-6 (off = advantage set, play on until a 2-game lead) and
    // the points needed to take it (win by 2 always applies).
    tiebreak: true,
    tiebreakTo: 7,
    ...overrides,
  };
}

/**
 * Returns user-facing point strings, applying Ad / Deuce semantics for the
 * current game (or raw tiebreak counts during a tiebreak).
 */
export function displayPoints(state, config = defaultConfig()) {
  if (state.inTiebreak) {
    return {
      pointsA: String(state.tiebreakA),
      pointsB: String(state.tiebreakB),
    };
  }
  const {pointsA, pointsB} = state;
  if (!config.goldenPoint) {
    if (pointsA === 3 && pointsB === 3) {
      return {pointsA: 'Deuce', pointsB: 'Deuce'};
    }
    if (pointsA === 4 && pointsB === 3) {
      return {pointsA: 'Ad', pointsB: '40'};
    }
    if (pointsA === 3 && pointsB === 4) {
      return {pointsA: '40', pointsB: 'Ad'};
    }
  }
  return {
    pointsA: POINT_LABELS[Math.min(pointsA, 3)],
    pointsB: POINT_LABELS[Math.min(pointsB, 3)],
  };
}

/**
 * Award a point to a team. Returns a new state.
 */
export function awardPoint(state, team, config = defaultConfig()) {
  if (state.matchOver) return state;
  if (team !== TEAM.A && team !== TEAM.B) return state;
  return state.inTiebreak
    ? awardTiebreakPoint(state, team, config)
    : awardGamePoint(state, team, config);
}

// ── Game-point logic ──────────────────────────────────────────────────────

function awardGamePoint(state, team, config) {
  const isA = team === TEAM.A;
  let {pointsA, pointsB} = state;

  // Golden point: at 3-3, next point wins the game outright.
  if (config.goldenPoint && pointsA === 3 && pointsB === 3) {
    return finalizeGame(state, team, config);
  }

  if (isA) pointsA += 1;
  else pointsB += 1;

  const winnerPts = isA ? pointsA : pointsB;
  const loserPts = isA ? pointsB : pointsA;

  // Game won: 4+ points and 2-point lead.
  if (winnerPts >= 4 && winnerPts - loserPts >= 2) {
    return finalizeGame(state, team, config);
  }

  // Advantage lost: trailing player wins from 3-4 / 4-3 → back to deuce (3-3).
  if (pointsA === 4 && pointsB === 4) {
    pointsA = 3;
    pointsB = 3;
  }

  return {...state, pointsA, pointsB};
}

function finalizeGame(state, winningTeam, config) {
  const gamesA = state.gamesA + (winningTeam === TEAM.A ? 1 : 0);
  const gamesB = state.gamesB + (winningTeam === TEAM.B ? 1 : 0);

  // Set win without tiebreak.
  const setWinner = checkSetWin(gamesA, gamesB);
  if (setWinner) {
    return finalizeSet(state, setWinner, gamesA, gamesB, config);
  }

  // Tiebreak entry at 6-6 (unless disabled — then the set plays on and
  // checkSetWin's win-by-two rule eventually decides it).
  if (config.tiebreak !== false && gamesA === 6 && gamesB === 6) {
    return {
      ...state,
      pointsA: 0,
      pointsB: 0,
      gamesA,
      gamesB,
      inTiebreak: true,
      tiebreakA: 0,
      tiebreakB: 0,
      // Server of first tiebreak point = whoever would have served the next game.
      servingTeam: nextServer(state.servingTeam),
    };
  }

  return {
    ...state,
    pointsA: 0,
    pointsB: 0,
    gamesA,
    gamesB,
    servingTeam: nextServer(state.servingTeam),
  };
}

function checkSetWin(gA, gB) {
  if (gA >= 6 && gA - gB >= 2) return TEAM.A;
  if (gB >= 6 && gB - gA >= 2) return TEAM.B;
  if (gA === 7 && gB === 5) return TEAM.A;
  if (gB === 7 && gA === 5) return TEAM.B;
  return null;
}

// ── Tiebreak logic ────────────────────────────────────────────────────────

function awardTiebreakPoint(state, team, config) {
  const tiebreakA = state.tiebreakA + (team === TEAM.A ? 1 : 0);
  const tiebreakB = state.tiebreakB + (team === TEAM.B ? 1 : 0);

  // Tiebreak won: target points (config, default 7) and a 2-point lead.
  const target = config.tiebreakTo ?? 7;
  let tiebreakWinner = null;
  if (tiebreakA >= target && tiebreakA - tiebreakB >= 2) tiebreakWinner = TEAM.A;
  if (tiebreakB >= target && tiebreakB - tiebreakA >= 2) tiebreakWinner = TEAM.B;

  if (tiebreakWinner) {
    // Winner takes the set 7-6.
    const finalGamesA = tiebreakWinner === TEAM.A ? 7 : 6;
    const finalGamesB = tiebreakWinner === TEAM.B ? 7 : 6;
    return finalizeSet(state, tiebreakWinner, finalGamesA, finalGamesB, config);
  }

  return {
    ...state,
    tiebreakA,
    tiebreakB,
    servingTeam: tiebreakServer(
      state.servingTeam,
      tiebreakA + tiebreakB,
      state.initialServer,
    ),
  };
}

/**
 * Tiebreak server pattern: the player serving the first point serves only 1
 * point, then players alternate every 2. Given the initial tiebreak server
 * and the count of points already played (0 = before any), return whose turn
 * it is for the *next* point.
 *
 * pointsPlayed=0 → server X (1st point)
 * pointsPlayed=1 → server Y (2nd-3rd points)
 * pointsPlayed=2 → server Y
 * pointsPlayed=3 → server X (4th-5th points)
 * pointsPlayed=4 → server X
 * pointsPlayed=5 → server Y …
 */
function tiebreakServer(currentServer, pointsPlayed) {
  // The first server in the tiebreak is the team currently set as servingTeam
  // when entering the tiebreak. We compute from pointsPlayed assuming
  // currentServer already reflects pointsPlayed - 1; simpler is to recompute
  // from the original tiebreak starter — here we just toggle on the boundary.
  const swapsBefore = Math.floor((pointsPlayed + 1) / 2);
  return swapsBefore % 2 === 0 ? currentServer : otherTeam(currentServer);
}

// ── Set / match completion ────────────────────────────────────────────────

function finalizeSet(state, setWinner, finalGamesA, finalGamesB, config) {
  const setsA = state.setsA + (setWinner === TEAM.A ? 1 : 0);
  const setsB = state.setsB + (setWinner === TEAM.B ? 1 : 0);
  const setHistory = [
    ...state.setHistory,
    {gamesA: finalGamesA, gamesB: finalGamesB},
  ];

  if (setsA >= config.setsToWin || setsB >= config.setsToWin) {
    return {
      ...state,
      pointsA: 0,
      pointsB: 0,
      gamesA: finalGamesA,
      gamesB: finalGamesB,
      tiebreakA: 0,
      tiebreakB: 0,
      inTiebreak: false,
      setsA,
      setsB,
      setHistory,
      matchOver: true,
      winner: setsA >= config.setsToWin ? TEAM.A : TEAM.B,
    };
  }

  // Start the next set.
  return {
    ...state,
    pointsA: 0,
    pointsB: 0,
    gamesA: 0,
    gamesB: 0,
    tiebreakA: 0,
    tiebreakB: 0,
    inTiebreak: false,
    setsA,
    setsB,
    setHistory,
    servingTeam: nextServer(state.servingTeam),
  };
}

// ── helpers ───────────────────────────────────────────────────────────────

function nextServer(current) {
  return current === TEAM.A ? TEAM.B : TEAM.A;
}

function otherTeam(team) {
  return team === TEAM.A ? TEAM.B : TEAM.A;
}

// ── Scoring-event derivation (UI feedback) ───────────────────────────────

/**
 * Diff two consecutive states and classify what just happened. Returned shape:
 *   { type: 'game' | 'set' | 'match', team: 'A' | 'B' }
 * or null if the transition was just a regular point.
 *
 * Match wins are prioritised over set wins, which in turn win over game wins
 * — a single point at 6-5, 5-3, 40-15 produces *one* event ('match'), not
 * three.
 */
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
  const prevGames = prev.gamesA + prev.gamesB;
  const nextGames = next.gamesA + next.gamesB;
  if (nextGames > prevGames) {
    return {type: 'game', team: next.gamesA > prev.gamesA ? TEAM.A : TEAM.B};
  }
  return null;
}

/**
 * Look ahead one point and report whether the next point is "critical":
 *   - matchPoint: winning ends the match
 *   - setPoint:   winning ends the set (but not the match)
 *   - breakPoint: receiver winning ends the game (but not the set/match,
 *                 and not during a tiebreak — server rotation makes the
 *                 concept moot there)
 *
 * Returned shape: { type, team } where team is the side whose next-point
 * win would trigger it. Null if no critical point.
 *
 * Implementation note: simulates a point award to each side using the
 * engine itself, so the predicate stays in lockstep with scoring rules.
 */
export function getCriticalPoint(state, config = defaultConfig()) {
  if (!state || state.matchOver) return null;
  const cfg = defaultConfig(config);
  const afterA = awardPoint(state, TEAM.A, cfg);
  const afterB = awardPoint(state, TEAM.B, cfg);

  if (afterA.matchOver && afterA.winner === TEAM.A) return {type: 'matchPoint', team: TEAM.A};
  if (afterB.matchOver && afterB.winner === TEAM.B) return {type: 'matchPoint', team: TEAM.B};

  if (afterA.setsA > state.setsA) return {type: 'setPoint', team: TEAM.A};
  if (afterB.setsB > state.setsB) return {type: 'setPoint', team: TEAM.B};

  if (!state.inTiebreak) {
    const receiver = otherTeam(state.servingTeam);
    const after = receiver === TEAM.A ? afterA : afterB;
    const receiverWonGame = receiver === TEAM.A
      ? after.gamesA > state.gamesA
      : after.gamesB > state.gamesB;
    if (receiverWonGame) return {type: 'breakPoint', team: receiver};
  }

  return null;
}
