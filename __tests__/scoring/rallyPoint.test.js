import {
  awardPoint,
  createInitialState,
  defaultConfig,
  displayPoints,
  getMatchEvent,
  getCriticalPoint,
  resolveCap,
  TEAM,
} from '../../src/features/streaming/scoring/rallyPoint';

// Award `n` points to a team in a row.
function run(state, team, n, config) {
  let s = state;
  for (let i = 0; i < n; i++) s = awardPoint(s, team, config);
  return s;
}

describe('rallyPoint — game scoring', () => {
  test('points accumulate as plain integers', () => {
    let s = createInitialState();
    s = awardPoint(s, TEAM.A);
    s = awardPoint(s, TEAM.B);
    s = awardPoint(s, TEAM.A);
    expect(displayPoints(s)).toEqual({pointsA: '2', pointsB: '1'});
  });

  test('badminton: first to 21 wins the game and the game is recorded', () => {
    const cfg = defaultConfig(); // 21, winBy 2, cap 30, best-of-3
    let s = createInitialState(cfg);
    s = run(s, TEAM.A, 21, cfg);
    expect(s.setsA).toBe(1);
    expect(s.setHistory).toEqual([{gamesA: 21, gamesB: 0}]);
    expect(s.pointsA).toBe(0); // reset for next game
    expect(s.matchOver).toBe(false);
  });

  test('must win by 2 — 20-20 does not end the game', () => {
    const cfg = defaultConfig();
    let s = createInitialState(cfg);
    s = run(s, TEAM.A, 20, cfg);
    s = run(s, TEAM.B, 20, cfg);
    expect(s.setsA).toBe(0);
    expect(s.setsB).toBe(0);
    s = run(s, TEAM.A, 2, cfg); // 22-20
    expect(s.setsA).toBe(1);
    expect(s.setHistory[0]).toEqual({gamesA: 22, gamesB: 20});
  });

  test('cap ends the game at 30 even without a 2-point margin', () => {
    const cfg = defaultConfig(); // cap 30
    let s = createInitialState(cfg);
    s = run(s, TEAM.A, 20, cfg);
    s = run(s, TEAM.B, 20, cfg); // 20-20
    for (let i = 0; i < 9; i++) {
      s = awardPoint(s, TEAM.A, cfg);
      s = awardPoint(s, TEAM.B, cfg); // alternate up to 29-29 (margin never 2)
    }
    expect(s.setsA).toBe(0);
    s = awardPoint(s, TEAM.A, cfg); // 30-29 → cap
    expect(s.setsA).toBe(1);
    expect(s.setHistory[0]).toEqual({gamesA: 30, gamesB: 29});
  });

  test('best-of-3: winning 2 games ends the match', () => {
    const cfg = defaultConfig();
    let s = createInitialState(cfg);
    s = run(s, TEAM.A, 21, cfg); // game 1
    s = run(s, TEAM.A, 21, cfg); // game 2
    expect(s.matchOver).toBe(true);
    expect(s.winner).toBe(TEAM.A);
    expect(s.setsA).toBe(2);
  });

  test('match cannot continue past completion', () => {
    const cfg = defaultConfig();
    let s = createInitialState(cfg);
    s = run(s, TEAM.A, 21, cfg);
    s = run(s, TEAM.A, 21, cfg);
    const after = awardPoint(s, TEAM.B, cfg);
    expect(after).toBe(s);
  });
});

describe('rallyPoint — pickleball config (11, best-of-3)', () => {
  const cfg = defaultConfig({pointsToWin: 11, cap: null, gamesToWin: 2});

  test('first to 11 by 2 wins the game', () => {
    let s = createInitialState(cfg);
    s = run(s, TEAM.B, 11, cfg);
    expect(s.setsB).toBe(1);
    expect(s.setHistory[0]).toEqual({gamesA: 0, gamesB: 11});
  });

  test('no cap — deuce runs until a 2-point margin', () => {
    let s = createInitialState(cfg);
    s = run(s, TEAM.A, 10, cfg);
    s = run(s, TEAM.B, 10, cfg); // 10-10
    for (let i = 0; i < 2; i++) {
      s = awardPoint(s, TEAM.A, cfg);
      s = awardPoint(s, TEAM.B, cfg); // 12-12, still no winner (no cap)
    }
    expect(s.setsA).toBe(0);
    expect(s.setsB).toBe(0);
  });
});

describe('rallyPoint — serve rotation', () => {
  test("rally mode: server becomes the side that won the last rally", () => {
    const cfg = defaultConfig({serveMode: 'rally', initialServer: TEAM.A});
    let s = createInitialState(cfg);
    s = awardPoint(s, TEAM.B, cfg);
    expect(s.servingTeam).toBe(TEAM.B);
    s = awardPoint(s, TEAM.A, cfg);
    expect(s.servingTeam).toBe(TEAM.A);
  });

  test('alternate mode (table tennis): serve switches every 2 points', () => {
    const cfg = defaultConfig({
      pointsToWin: 11,
      cap: null,
      gamesToWin: 4,
      serveMode: 'alternate',
      serveEvery: 2,
      initialServer: TEAM.A,
    });
    let s = createInitialState(cfg);
    // After 0 points server = A; after the 2nd point it flips to B.
    s = awardPoint(s, TEAM.A, cfg); // 1 point played → still A serving for pt 2
    expect(s.servingTeam).toBe(TEAM.A);
    s = awardPoint(s, TEAM.B, cfg); // 2 points → flip to B
    expect(s.servingTeam).toBe(TEAM.B);
    s = awardPoint(s, TEAM.A, cfg); // 3 points → still B
    expect(s.servingTeam).toBe(TEAM.B);
    s = awardPoint(s, TEAM.B, cfg); // 4 points → flip to A
    expect(s.servingTeam).toBe(TEAM.A);
  });
});

describe('rallyPoint — events & critical points', () => {
  const cfg = defaultConfig();

  test('game win surfaces a set event; match win a match event', () => {
    let s = createInitialState(cfg);
    const before = run(s, TEAM.A, 20, cfg);
    const after = awardPoint(before, TEAM.A, cfg);
    expect(getMatchEvent(before, after)).toEqual({type: 'set', team: TEAM.A});
  });

  test('game point is reported as a set point', () => {
    const cfg2 = defaultConfig();
    let s = createInitialState(cfg2);
    s = run(s, TEAM.A, 20, cfg2); // 20-0, next point wins the game (not match)
    expect(getCriticalPoint(s, cfg2)).toEqual({type: 'setPoint', team: TEAM.A});
  });

  test('match point when one game from winning the match', () => {
    const cfg2 = defaultConfig();
    let s = createInitialState(cfg2);
    s = run(s, TEAM.A, 21, cfg2); // game 1 to A
    s = run(s, TEAM.A, 20, cfg2); // 20-0 in game 2
    expect(getCriticalPoint(s, cfg2)).toEqual({type: 'matchPoint', team: TEAM.A});
  });
});

// ── Web-parity rules (OBScoreboard_Frontend packages/scoreboard-core) ────────

describe('rallyPoint — cap tracks pointsToWin', () => {
  // The web derives the BWF ceiling as firstToPoints + 9, so shortening the
  // game must shorten the cap with it (an 11-point game caps at 20, not 30).
  test('an 11-point badminton game caps at 20', () => {
    const cfg = defaultConfig({pointsToWin: 11}); // capOffset 9 → cap 20
    expect(resolveCap(cfg)).toBe(20);
    let s = createInitialState(cfg);
    s = run(s, TEAM.A, 10, cfg);
    s = run(s, TEAM.B, 10, cfg); // 10-10
    for (let i = 0; i < 9; i++) {
      s = awardPoint(s, TEAM.A, cfg);
      s = awardPoint(s, TEAM.B, cfg); // alternate to 19-19, margin never 2
    }
    expect(s.setsA).toBe(0);
    s = awardPoint(s, TEAM.A, cfg); // 20-19 → cap
    expect(s.setsA).toBe(1);
    expect(s.setHistory[0]).toEqual({gamesA: 20, gamesB: 19});
  });

  test('the default 21-point game still caps at 30', () => {
    expect(resolveCap(defaultConfig())).toBe(30);
  });

  test('an explicit cap overrides the derived one, and null means no cap', () => {
    expect(resolveCap(defaultConfig({pointsToWin: 11, cap: 15}))).toBe(15);
    expect(resolveCap(defaultConfig({pointsToWin: 11, cap: null}))).toBe(null);
  });

  test('capOffset: null removes the ceiling entirely', () => {
    expect(resolveCap(defaultConfig({capOffset: null}))).toBe(null);
  });
});

describe('rallyPoint — serve at the start of a new game', () => {
  test('rally mode (badminton): the winner of the game serves first', () => {
    const cfg = defaultConfig({serveMode: 'rally', initialServer: TEAM.A});
    let s = createInitialState(cfg);
    s = run(s, TEAM.B, 21, cfg); // B takes game 1
    expect(s.initialServer).toBe(TEAM.B);
    expect(s.servingTeam).toBe(TEAM.B);
  });

  test('alternate mode (table tennis): games 1 and 2 share an opener, then it alternates', () => {
    // WEB PARITY, deliberately not the ITTF rule. The web flips a flag that
    // starts FALSE while player 1 is already serving, so its first flip lands
    // back on the same side: openers run A, A, B, A, B … rather than A, B, A.
    // Matched so the serve indicator agrees with the web mid-broadcast — see
    // rallyPoint.finalizeGame. Changing this to strict alternation will make
    // __tests__/scoring/webBehaviourParity.test.js fail, which is the point.
    const cfg = defaultConfig({
      pointsToWin: 11,
      cap: null,
      gamesToWin: 3,
      serveMode: 'alternate',
      initialServer: TEAM.A,
    });
    let s = createInitialState(cfg);
    expect(s.initialServer).toBe(TEAM.A);

    // A wins game 1 outright — game 2 still opens with A.
    s = run(s, TEAM.A, 11, cfg);
    expect(s.initialServer).toBe(TEAM.A);
    expect(s.servingTeam).toBe(TEAM.A);

    // Only from game 3 does the opener move across.
    s = run(s, TEAM.A, 11, cfg);
    expect(s.initialServer).toBe(TEAM.B);
    expect(s.servingTeam).toBe(TEAM.B);
  });
});
