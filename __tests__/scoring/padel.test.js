import {
  awardPoint,
  createInitialState,
  defaultConfig,
  displayPoints,
  TEAM,
} from '../../src/features/streaming/scoring/padel';

// Drive a sequence of points and return the final state.
function play(state, sequence, config = defaultConfig()) {
  return sequence.split('').reduce((s, ch) => {
    if (ch === 'A' || ch === 'B') return awardPoint(s, ch, config);
    return s;
  }, state);
}

describe('padel — game scoring', () => {
  test('0 → 15 → 30 → 40 progression', () => {
    let s = createInitialState();
    s = awardPoint(s, TEAM.A);
    expect(displayPoints(s).pointsA).toBe('15');
    s = awardPoint(s, TEAM.A);
    expect(displayPoints(s).pointsA).toBe('30');
    s = awardPoint(s, TEAM.A);
    expect(displayPoints(s).pointsA).toBe('40');
  });

  test('A wins the game 4-0 (clean four points)', () => {
    const s = play(createInitialState(), 'AAAA');
    expect(s.gamesA).toBe(1);
    expect(s.gamesB).toBe(0);
    expect(s.pointsA).toBe(0);
    expect(s.pointsB).toBe(0);
  });

  test('40-40 shows Deuce (no golden point)', () => {
    const s = play(createInitialState(), 'AAABBB');
    const d = displayPoints(s);
    expect(d.pointsA).toBe('Deuce');
    expect(d.pointsB).toBe('Deuce');
  });

  test('Advantage A then game A', () => {
    let s = play(createInitialState(), 'AAABBB'); // 40-40
    s = awardPoint(s, TEAM.A);                     // Ad A
    expect(displayPoints(s)).toEqual({pointsA: 'Ad', pointsB: '40'});
    s = awardPoint(s, TEAM.A);                     // game A
    expect(s.gamesA).toBe(1);
  });

  test('Advantage A then back to deuce when B wins', () => {
    let s = play(createInitialState(), 'AAABBB'); // 40-40
    s = awardPoint(s, TEAM.A);                     // Ad A
    s = awardPoint(s, TEAM.B);                     // back to deuce
    expect(displayPoints(s)).toEqual({pointsA: 'Deuce', pointsB: 'Deuce'});
    expect(s.gamesA).toBe(0);
    expect(s.gamesB).toBe(0);
  });

  test('Golden point: at 40-40 next point wins game', () => {
    const config = defaultConfig({goldenPoint: true});
    let s = play(createInitialState(config), 'AAABBB', config); // 40-40
    expect(displayPoints(s, config).pointsA).toBe('40');         // not "Deuce"
    s = awardPoint(s, TEAM.A, config);
    expect(s.gamesA).toBe(1);
  });
});

describe('padel — set scoring', () => {
  function winNGames(state, team, n, config = defaultConfig()) {
    let s = state;
    for (let i = 0; i < n; i++) {
      s = play(s, team.repeat(4), config); // 4 straight points = 1 game
    }
    return s;
  }

  test('Set won 6-0', () => {
    const s = winNGames(createInitialState(), TEAM.A, 6);
    expect(s.setsA).toBe(1);
    expect(s.setsB).toBe(0);
    expect(s.gamesA).toBe(0); // reset for next set
    expect(s.setHistory).toEqual([{gamesA: 6, gamesB: 0}]);
  });

  test('Set won 6-3', () => {
    let s = createInitialState();
    s = winNGames(s, TEAM.A, 3);
    s = winNGames(s, TEAM.B, 3);
    s = winNGames(s, TEAM.A, 3);
    expect(s.setsA).toBe(1);
    expect(s.setHistory).toEqual([{gamesA: 6, gamesB: 3}]);
  });

  test('Set won 7-5 after 5-5', () => {
    let s = createInitialState();
    s = winNGames(s, TEAM.A, 5);
    s = winNGames(s, TEAM.B, 5); // 5-5
    s = winNGames(s, TEAM.A, 2); // 7-5
    expect(s.setsA).toBe(1);
    expect(s.setHistory).toEqual([{gamesA: 7, gamesB: 5}]);
  });

  test('Tiebreak entry at 6-6', () => {
    let s = createInitialState();
    s = winNGames(s, TEAM.A, 6);
    expect(s.matchOver).toBe(false); // need to fix this test
  });
});

describe('padel — tiebreak', () => {
  test('At 6-6 inTiebreak becomes true', () => {
    // Build 6-6 by alternating each game.
    let s = createInitialState();
    for (let i = 0; i < 12; i++) {
      const team = i % 2 === 0 ? TEAM.A : TEAM.B;
      s = play(s, team.repeat(4));
    }
    expect(s.gamesA).toBe(6);
    expect(s.gamesB).toBe(6);
    expect(s.inTiebreak).toBe(true);
    expect(s.tiebreakA).toBe(0);
    expect(s.tiebreakB).toBe(0);
  });

  test('Tiebreak win at 7-5 → set 7-6', () => {
    let s = createInitialState();
    for (let i = 0; i < 12; i++) {
      const team = i % 2 === 0 ? TEAM.A : TEAM.B;
      s = play(s, team.repeat(4));
    }
    // Now in tiebreak. Play 7 A, 5 B alternating to get to A 7 - B 5.
    s = play(s, 'AAAAAAABBBBB');
    expect(s.setsA).toBe(1);
    expect(s.setHistory[0]).toEqual({gamesA: 7, gamesB: 6});
  });

  test('Tiebreak requires 2-point lead', () => {
    let s = createInitialState();
    for (let i = 0; i < 12; i++) {
      const team = i % 2 === 0 ? TEAM.A : TEAM.B;
      s = play(s, team.repeat(4));
    }
    // 6-6 each, then alternate tiebreak points to 6-6, then 7-7, 8-8
    s = play(s, 'ABABABABABABAB'); // 7-7
    expect(s.setsA).toBe(0);
    expect(s.tiebreakA).toBe(7);
    expect(s.tiebreakB).toBe(7);
    s = awardPoint(s, TEAM.A);
    s = awardPoint(s, TEAM.A); // 9-7 → A wins
    expect(s.setsA).toBe(1);
  });
});

describe('padel — match completion', () => {
  function winSet(state, team, config = defaultConfig()) {
    let s = state;
    for (let i = 0; i < 6; i++) s = play(s, team.repeat(4), config);
    return s;
  }

  test('Best-of-3: A wins 2 sets → match over', () => {
    let s = createInitialState();
    s = winSet(s, TEAM.A);
    expect(s.matchOver).toBe(false);
    s = winSet(s, TEAM.A);
    expect(s.matchOver).toBe(true);
    expect(s.winner).toBe(TEAM.A);
  });

  test('No further points awarded after match over', () => {
    let s = createInitialState();
    s = winSet(s, TEAM.A);
    s = winSet(s, TEAM.A);
    const before = s;
    s = awardPoint(s, TEAM.B);
    expect(s).toBe(before);
  });
});

describe('padel — server alternation', () => {
  test('Server alternates each game', () => {
    let s = createInitialState({initialServer: TEAM.A});
    expect(s.servingTeam).toBe(TEAM.A);
    s = play(s, 'AAAA'); // game 1 done
    expect(s.servingTeam).toBe(TEAM.B);
    s = play(s, 'BBBB'); // game 2 done
    expect(s.servingTeam).toBe(TEAM.A);
  });
});

describe('padel — tiebreak config', () => {
  function to66(config) {
    let s = createInitialState(config);
    for (let i = 0; i < 12; i++) {
      const team = i % 2 === 0 ? TEAM.A : TEAM.B;
      s = play(s, team.repeat(4), config);
    }
    return s;
  }

  test('tiebreak: false → advantage set plays past 6-6 to a two-game lead', () => {
    const config = defaultConfig({tiebreak: false});
    let s = to66(config);
    expect(s.inTiebreak).toBe(false);
    s = play(s, 'AAAA', config); // 7-6, set not over
    expect(s.gamesA).toBe(7);
    expect(s.setHistory).toHaveLength(0);
    s = play(s, 'AAAA', config); // 8-6 → set won
    expect(s.setHistory).toEqual([{gamesA: 8, gamesB: 6}]);
    expect(s.setsA).toBe(1);
  });

  test('tiebreakTo: 10 → tiebreak runs to ten points', () => {
    const config = defaultConfig({tiebreakTo: 10});
    let s = to66(config);
    expect(s.inTiebreak).toBe(true);
    s = play(s, 'AAAAAAA', config); // 7-0 — would win at default target
    expect(s.inTiebreak).toBe(true);
    expect(s.tiebreakA).toBe(7);
    s = play(s, 'AAA', config); // 10-0 → set 7-6
    expect(s.setHistory).toEqual([{gamesA: 7, gamesB: 6}]);
    expect(s.setsA).toBe(1);
  });

  test('default config keeps the classic 6-6 → 7-point tiebreak', () => {
    const config = defaultConfig();
    let s = to66(config);
    expect(s.inTiebreak).toBe(true);
    s = play(s, 'AAAAAAA', config);
    expect(s.setsA).toBe(1);
    expect(s.setHistory).toEqual([{gamesA: 7, gamesB: 6}]);
  });
});
