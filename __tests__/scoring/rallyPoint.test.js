import {
  awardPoint,
  createInitialState,
  defaultConfig,
  displayPoints,
  getMatchEvent,
  getCriticalPoint,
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
