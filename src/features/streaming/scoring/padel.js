/**
 * Padel scoring engine — pure functions over an immutable state object.
 *
 * Rules encoded:
 *   • Game points: 0 → 15 → 30 → 40 → game (internal counts 0, 1, 2, 3, 4+).
 *   • Deuce at 40-40, then advantage / back to deuce until 2-point lead.
 *   • Point mode at 40-40 (mirrors the web's padelPointMode):
 *       'standard' advantage play — deuce repeats until a 2-point lead.
 *       'golden'   the very next point after the first deuce wins the game.
 *       'star'     the THIRD deuce becomes a deciding "Star Point"; the first
 *                  two play advantage as normal.
 *   • Set: first to `firstToGames` by 2 (6-0..6-4, 7-5); tiebreak at N-all.
 *   • Tiebreak: first to `tiebreakTo` by 2; winner takes the set N+1 - N.
 *   • Match: best-of-N sets (default 2, i.e. best-of-3).
 *   • Server alternates every game; tiebreak follows 1-2-2-2 pattern.
 *
 * State shape (do not mutate — always return new objects):
 *   {
 *     pointsA, pointsB              integers, 0..3 normally, 4 when "Ad"
 *     gamesA, gamesB                games won in the current set
 *     setsA, setsB                  sets won in the match
 *     setHistory                    [{ gamesA, gamesB }] for finished sets
 *     deuceCount                    how many times THIS game has reached deuce
 *                                   (star-point mode; 0 until the first deuce)
 *     inTiebreak, tiebreakA, tiebreakB
 *     servingTeam                   'A' | 'B'
 *     initialServer                 'A' | 'B'  (who served the first game of the match)
 *     matchOver, winner             match completion state
 *   }
 */

export const TEAM = {A: 'A', B: 'B'};

const POINT_LABELS = ['0', '15', '30', '40'];

/** Web spellings — the frame stores the literal string 'AD', and ★ for a star point. */
const ADVANTAGE = 'AD';
const STAR = '★';

/** Deuces played before the star point decides the game (web parity). */
const STAR_POINT_DEUCE = 3;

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
    deuceCount: 0,
    inTiebreak: false,
    tiebreakA: 0,
    tiebreakB: 0,
    tiebreakServerStart: null,
    servingTeam: initialServer,
    initialServer,
    matchOver: false,
    winner: null,
  };
}

export function defaultConfig(overrides = {}) {
  const config = {
    // 'standard' | 'golden' | 'star' — see the module header. `goldenPoint`
    // stays supported as the legacy boolean form (persisted scoring configs and
    // the legacy `golden_point` column still use it).
    pointMode: 'standard',
    goldenPoint: false,
    setsToWin: 2,
    initialServer: TEAM.A,
    // Games needed to take a set (web: firstToGames). 6 is the standard set;
    // 4 is the common short/express format.
    firstToGames: 6,
    // Tiebreak at firstToGames-all (off = advantage set, play on until a
    // 2-game lead) and the points needed to take it (win by 2 always applies).
    tiebreak: true,
    tiebreakTo: 7,
    ...overrides,
  };
  // Legacy boolean wins only when no explicit mode was given, so an old stream
  // saved with {goldenPoint: true} still scores golden points.
  if (overrides.pointMode === undefined && config.goldenPoint) {
    config.pointMode = 'golden';
  }
  config.goldenPoint = config.pointMode === 'golden';
  return config;
}

/**
 * The active point mode, tolerant of a config that was assembled by hand
 * rather than through {@link defaultConfig} (persisted scoring configs carry
 * only the legacy `goldenPoint` boolean).
 */
export function pointModeOf(config = {}) {
  if (config.pointMode) return config.pointMode;
  return config.goldenPoint ? 'golden' : 'standard';
}

/** True when the point about to be played at deuce decides the game outright. */
export function isSuddenDeathDeuce(state, config) {
  const mode = pointModeOf(config);
  if (mode === 'golden') return true;
  return mode === 'star' && (state.deuceCount ?? 0) >= STAR_POINT_DEUCE;
}

/**
 * Which deuce this game is on in STAR-POINT mode — 1 or 2 — or null.
 *
 * The web announces every deuce of a star game, not just the deciding one:
 * "Deuce 1" at 40-40, "Deuce 2" when advantage is pulled back, then
 * "Star Point" on the third. Mobile tracked `deuceCount` for the Star Point but
 * never surfaced the first two, so two of the web's notices never went to air.
 *
 * Returns null on the deciding deuce — that is `isSuddenDeathDeuce`'s job and
 * announces as "Star Point" — and null in every other mode, because a standard
 * deuce is deliberately silent on the web (`showNotice = false` at 40-40) and a
 * golden-point deuce announces "Golden Point".
 */
export function starDeuceOrdinal(state, config) {
  if (pointModeOf(config) !== 'star') return null;
  if (state.inTiebreak) return null;
  if (state.pointsA !== 3 || state.pointsB !== 3) return null;
  const n = state.deuceCount ?? 0;
  return n >= 1 && n < STAR_POINT_DEUCE ? n : null;
}

/**
 * Returns user-facing point strings for the current game (or raw tiebreak
 * counts during a tiebreak).
 *
 * WEB PARITY, and it is load-bearing rather than cosmetic. The web stores the
 * game frame as 0/15/30/40/'AD'/null and every board prints it verbatim, so:
 *   • deuce reads 40 · 40, NOT the word "Deuce";
 *   • advantage reads AD against a BLANK, because the web nulls the other cell;
 *   • the deciding Star Point replaces both with ★ (the web does this in
 *     pickleball-blue-svg's `isPadelStarPointDeuce`, keyed off the notice).
 * Mobile printed "Deuce" and "Ad"/"40" instead. Those went unnoticed while the
 * point never reached a board at all; now that the Pickleball family draws the
 * live point box (~44px wide) "Deuce" would simply overrun its cell.
 */
export function displayPoints(state, config = defaultConfig()) {
  if (state.inTiebreak) {
    return {
      pointsA: String(state.tiebreakA),
      pointsB: String(state.tiebreakB),
    };
  }
  const {pointsA, pointsB} = state;
  if (pointsA === 3 && pointsB === 3 && isSuddenDeathDeuce(state, config)) {
    // Golden point announces itself through the notice band and keeps 40-40;
    // only the star point restyles the score itself.
    if (pointModeOf(config) === 'star') return {pointsA: STAR, pointsB: STAR};
  }
  if (pointModeOf(config) !== 'golden') {
    if (pointsA === 4 && pointsB === 3) {
      return {pointsA: ADVANTAGE, pointsB: ''};
    }
    if (pointsA === 3 && pointsB === 4) {
      return {pointsA: '', pointsB: ADVANTAGE};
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
  const atDeuce = pointsA === 3 && pointsB === 3;

  // Sudden death at deuce: golden point every time, star point on the third.
  if (atDeuce && isSuddenDeathDeuce(state, config)) {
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

  // Reaching 40-40 opens a deuce; coming back from advantage opens the next
  // one. Counted for every mode (cheap, and it is what drives star point).
  let deuceCount = state.deuceCount ?? 0;
  if (pointsA === 4 && pointsB === 4) {
    // Advantage lost: trailing side wins from 3-4 / 4-3 → back to deuce (3-3).
    pointsA = 3;
    pointsB = 3;
    deuceCount += 1;
  } else if (pointsA === 3 && pointsB === 3) {
    deuceCount = 1;
  }

  return {...state, pointsA, pointsB, deuceCount};
}

function finalizeGame(state, winningTeam, config) {
  const gamesA = state.gamesA + (winningTeam === TEAM.A ? 1 : 0);
  const gamesB = state.gamesB + (winningTeam === TEAM.B ? 1 : 0);
  const firstToGames = gamesTarget(config);

  // Set win without tiebreak.
  const setWinner = checkSetWin(gamesA, gamesB, firstToGames);
  if (setWinner) {
    return finalizeSet(state, setWinner, gamesA, gamesB, config);
  }

  // Tiebreak entry at N-all (unless disabled — then the set plays on and
  // checkSetWin's win-by-two rule eventually decides it).
  if (config.tiebreak !== false && gamesA === firstToGames && gamesB === firstToGames) {
    return {
      ...state,
      pointsA: 0,
      pointsB: 0,
      gamesA,
      gamesB,
      deuceCount: 0,
      inTiebreak: true,
      tiebreakA: 0,
      tiebreakB: 0,
      // Server of first tiebreak point = whoever would have served the next game.
      servingTeam: nextServer(state.servingTeam),
      // …and remembered, because the 1-2-2-2 pattern is defined RELATIVE TO the
      // player who opened the tiebreak. Deriving it from `servingTeam` instead
      // fed an already-swapped value back into an absolute formula, so the
      // swaps compounded and the serve came out on a 3-point cycle.
      tiebreakServerStart: nextServer(state.servingTeam),
    };
  }

  return {
    ...state,
    pointsA: 0,
    pointsB: 0,
    gamesA,
    gamesB,
    deuceCount: 0,
    servingTeam: nextServer(state.servingTeam),
  };
}

/** Games needed to take a set. Web parity: `firstToGames`, default 6. */
function gamesTarget(config) {
  return config?.firstToGames ?? 6;
}

// A set goes to whoever first reaches `firstTo` games with a two-game lead.
// This subsumes the classic 7-5 case (7 >= 6 and the margin is 2), so no
// special-casing is needed at other set lengths.
function checkSetWin(gA, gB, firstTo = 6) {
  if (gA >= firstTo && gA - gB >= 2) return TEAM.A;
  if (gB >= firstTo && gB - gA >= 2) return TEAM.B;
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
    // Winner takes the set N+1 games to N (7-6 at the standard set length).
    const won = gamesTarget(config);
    const finalGamesA = tiebreakWinner === TEAM.A ? won + 1 : won;
    const finalGamesB = tiebreakWinner === TEAM.B ? won + 1 : won;
    return finalizeSet(state, tiebreakWinner, finalGamesA, finalGamesB, config);
  }

  return {
    ...state,
    tiebreakA,
    tiebreakB,
    servingTeam: tiebreakServer(
      // Older saved states predate the field; falling back to the current
      // server keeps them scoring rather than throwing.
      state.tiebreakServerStart ?? state.servingTeam,
      tiebreakA + tiebreakB,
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
function tiebreakServer(startServer, pointsPlayed) {
  // ABSOLUTE: derived from the tiebreak's opening server, never from the
  // current one — see the note at the tiebreak entry above.
  const swapsBefore = Math.floor((pointsPlayed + 1) / 2);
  return swapsBefore % 2 === 0 ? startServer : otherTeam(startServer);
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
      deuceCount: 0,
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
    deuceCount: 0,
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
 *   - matchPoint:  winning ends the match
 *   - setPoint:    winning ends the set (but not the match)
 *   - goldenPoint: sudden-death deuce in golden-point mode — whoever wins the
 *                  next point takes the game
 *   - starPoint:   the deciding third deuce in star-point mode
 *   - breakPoint:  receiver winning ends the game (but not the set/match,
 *                  and not during a tiebreak — server rotation makes the
 *                  concept moot there)
 *
 * Returned shape: { type, team } where team is the side whose next-point
 * win would trigger it, or null for the two-sided golden/star points. Null if
 * no critical point.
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

  // Sudden-death deuce affects both sides, so it carries no team.
  if (!state.inTiebreak && state.pointsA === 3 && state.pointsB === 3 && isSuddenDeathDeuce(state, cfg)) {
    return {type: pointModeOf(cfg) === 'star' ? 'starPoint' : 'goldenPoint', team: null};
  }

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
