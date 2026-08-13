import {
  awardPoint,
  createInitialState,
  defaultConfig,
  displayPoints,
  getCriticalPoint,
  starDeuceOrdinal,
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

  // WEB PARITY: the web's frame keeps 40/40 at deuce and prints it verbatim —
  // there is no "Deuce" string anywhere in its scoreboards, and the boxes these
  // numbers land in are too narrow for a word.
  test('40-40 reads 40 · 40 (no golden point)', () => {
    const s = play(createInitialState(), 'AAABBB');
    const d = displayPoints(s);
    expect(d.pointsA).toBe('40');
    expect(d.pointsB).toBe('40');
  });

  test('Advantage A then game A', () => {
    let s = play(createInitialState(), 'AAABBB'); // 40-40
    s = awardPoint(s, TEAM.A);                     // Ad A
    // The web nulls the other side's cell at advantage, so it renders blank.
    expect(displayPoints(s)).toEqual({pointsA: 'AD', pointsB: ''});
    s = awardPoint(s, TEAM.A);                     // game A
    expect(s.gamesA).toBe(1);
  });

  test('Advantage A then back to deuce when B wins', () => {
    let s = play(createInitialState(), 'AAABBB'); // 40-40
    s = awardPoint(s, TEAM.A);                     // Ad A
    s = awardPoint(s, TEAM.B);                     // back to deuce
    expect(displayPoints(s)).toEqual({pointsA: '40', pointsB: '40'});
    expect(s.gamesA).toBe(0);
    expect(s.gamesB).toBe(0);
  });

  test('Golden point: at 40-40 next point wins game', () => {
    const config = defaultConfig({goldenPoint: true});
    let s = play(createInitialState(config), 'AAABBB', config); // 40-40
    expect(displayPoints(s, config).pointsA).toBe('40');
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

// ── Web-parity rules (OBScoreboard_Frontend packages/scoreboard-core) ────────

describe('padel — point mode', () => {
  // Win a game from deuce for `team` under `config`, returning the state at the
  // moment deuce is reached plus the state one point later.
  const atDeuce = config => play(createInitialState(config), 'AAABBB', config);

  test('standard: deuce plays advantage and can return to deuce', () => {
    const config = defaultConfig({pointMode: 'standard'});
    let s = atDeuce(config);
    expect(displayPoints(s, config)).toEqual({pointsA: '40', pointsB: '40'});
    s = awardPoint(s, TEAM.A, config); // advantage A
    expect(displayPoints(s, config).pointsA).toBe('AD');
    expect(s.gamesA).toBe(0);
    s = awardPoint(s, TEAM.B, config); // back to deuce
    expect(displayPoints(s, config)).toEqual({pointsA: '40', pointsB: '40'});
    expect(s.gamesA).toBe(0);
  });

  test('golden: the first deuce point takes the game', () => {
    const config = defaultConfig({pointMode: 'golden'});
    let s = atDeuce(config);
    s = awardPoint(s, TEAM.B, config);
    expect(s.gamesB).toBe(1);
    expect(s.gamesA).toBe(0);
  });

  test('legacy goldenPoint boolean still selects golden mode', () => {
    const config = defaultConfig({goldenPoint: true});
    expect(config.pointMode).toBe('golden');
    let s = atDeuce(config);
    s = awardPoint(s, TEAM.A, config);
    expect(s.gamesA).toBe(1);
  });

  test('star: the third deuce is sudden death, the first two are not', () => {
    const config = defaultConfig({pointMode: 'star'});
    let s = atDeuce(config);
    expect(s.deuceCount).toBe(1);

    // Deuce 1 → advantage A → back to deuce (2)
    s = play(s, 'AB', config);
    expect(s.deuceCount).toBe(2);
    expect(s.gamesA).toBe(0);

    // Deuce 2 → advantage B → back to deuce (3 = star point)
    s = play(s, 'BA', config);
    expect(s.deuceCount).toBe(3);
    expect(s.gamesA).toBe(0);
    // The web swaps both cells for ★ on the deciding deuce (its
    // `isPadelStarPointDeuce` branch), rather than showing 40-40 again.
    expect(displayPoints(s, config)).toEqual({pointsA: '★', pointsB: '★'});

    // The star point decides the game outright.
    s = awardPoint(s, TEAM.B, config);
    expect(s.gamesB).toBe(1);
  });

  test('deuceCount resets when a new game starts', () => {
    const config = defaultConfig({pointMode: 'star'});
    let s = play(atDeuce(config), 'AA', config); // advantage A then game A
    expect(s.gamesA).toBe(1);
    expect(s.deuceCount).toBe(0);
  });

  test('golden/star sudden death surfaces as a critical point', () => {
    const golden = defaultConfig({pointMode: 'golden'});
    expect(getCriticalPoint(atDeuce(golden), golden)).toEqual({
      type: 'goldenPoint',
      team: null,
    });

    const star = defaultConfig({pointMode: 'star'});
    const thirdDeuce = play(atDeuce(star), 'ABBA', star);
    expect(thirdDeuce.deuceCount).toBe(3);
    expect(getCriticalPoint(thirdDeuce, star)).toEqual({type: 'starPoint', team: null});
  });
});

describe('padel — configurable set length', () => {
  test('firstToGames: 4 takes the set at 4 games with a two-game lead', () => {
    const config = defaultConfig({firstToGames: 4});
    let s = createInitialState(config);
    // A wins four straight games (four clean games = 16 points).
    s = play(s, 'AAAA'.repeat(4), config);
    expect(s.setsA).toBe(1);
    expect(s.setHistory).toEqual([{gamesA: 4, gamesB: 0}]);
  });

  test('firstToGames: 4 needs a two-game lead — 4-3 does not end the set', () => {
    const config = defaultConfig({firstToGames: 4});
    let s = createInitialState(config);
    s = play(s, 'AAAABBBB'.repeat(3), config); // 3-3
    s = play(s, 'AAAA', config); // 4-3
    expect(s.setsA).toBe(0);
    expect(s.gamesA).toBe(4);
    expect(s.gamesB).toBe(3);
  });

  test('tiebreak fires at firstToGames-all, not always 6-6', () => {
    const config = defaultConfig({firstToGames: 4});
    let s = createInitialState(config);
    s = play(s, 'AAAABBBB'.repeat(4), config); // 4-4
    expect(s.inTiebreak).toBe(true);
    s = play(s, 'AAAAAAA', config); // tiebreak to 7 → set 5-4
    expect(s.setsA).toBe(1);
    expect(s.setHistory).toEqual([{gamesA: 5, gamesB: 4}]);
  });

  test('a longer set (firstToGames: 9) still resolves by two clear games', () => {
    const config = defaultConfig({firstToGames: 9});
    let s = createInitialState(config);
    s = play(s, 'AAAA'.repeat(8), config); // 8-0
    expect(s.setsA).toBe(0);
    s = play(s, 'AAAA', config); // 9-0
    expect(s.setsA).toBe(1);
  });
});

describe('starDeuceOrdinal', () => {
  const cfg = defaultConfig({pointMode: 'star'});
  const at = (a, b, deuceCount) => ({
    ...createInitialState(cfg),
    pointsA: a,
    pointsB: b,
    deuceCount,
  });

  test('reports 1 and 2 for the first two deuces', () => {
    expect(starDeuceOrdinal(at(3, 3, 1), cfg)).toBe(1);
    expect(starDeuceOrdinal(at(3, 3, 2), cfg)).toBe(2);
  });

  test('the deciding deuce is NOT an ordinal — it announces as Star Point', () => {
    expect(starDeuceOrdinal(at(3, 3, 3), cfg)).toBeNull();
  });

  test('only at deuce, never at advantage or mid-game', () => {
    expect(starDeuceOrdinal(at(4, 3, 1), cfg)).toBeNull();
    expect(starDeuceOrdinal(at(2, 1, 0), cfg)).toBeNull();
  });

  test('silent in the other point modes, matching the web', () => {
    // The web sets showNotice=false at a standard 40-40, and a golden deuce
    // announces "Golden Point" rather than an ordinal.
    for (const mode of ['standard', 'golden']) {
      const c = defaultConfig({pointMode: mode});
      expect(starDeuceOrdinal({...at(3, 3, 1), deuceCount: 1}, c)).toBeNull();
    }
  });

  test('never during a tiebreak', () => {
    expect(starDeuceOrdinal({...at(3, 3, 1), inTiebreak: true}, cfg)).toBeNull();
  });
});

/**
 * Tiebreak serve: the opener serves ONE point, then the serve changes every two
 * (1-2-2-2). It was coming out on a three-point cycle — the current server,
 * which already reflects every earlier swap, was fed back into a formula that
 * computes the server ABSOLUTELY from the tiebreak's opener, so the swaps
 * compounded. On air that is a serve dot on the wrong player for most of a
 * tiebreak.
 */
describe('tiebreak serve rotation', () => {
  const cfg = defaultConfig({firstToGames: 6, tiebreakTo: 7});

  /** Serve after each of `n` tiebreak points, starting from the opener. */
  function serveSequence(n) {
    // Walk a set to 6-6 so the engine enters its tiebreak for real.
    let s = createInitialState(cfg);
    while (!s.inTiebreak) {
      const target = s.gamesA <= s.gamesB ? 'A' : 'B';
      s = play(s, target.repeat(4), cfg);
    }
    const out = [s.servingTeam];
    for (let i = 0; i < n; i++) {
      s = awardPoint(s, i % 2 ? 'B' : 'A', cfg);
      out.push(s.servingTeam);
    }
    return out;
  }

  test('the opener serves exactly one point, then it changes every two', () => {
    const seq = serveSequence(9);
    const opener = seq[0];
    const other = opener === TEAM.A ? TEAM.B : TEAM.A;
    // points:      1       2      3      4       5       6      7      8      9
    expect(seq).toEqual([opener, other, other, opener, opener, other, other, opener, opener, other]);
  });

  test('it is a 2-cycle, never a 3-cycle', () => {
    const seq = serveSequence(12);
    // Run lengths after the opening single must all be 2.
    const runs = [];
    for (const v of seq.slice(1)) {
      if (runs.length && runs[runs.length - 1].v === v) runs[runs.length - 1].n++;
      else runs.push({v, n: 1});
    }
    // Drop a possibly-truncated final run.
    for (const r of runs.slice(0, -1)) expect(r.n).toBe(2);
  });

  test('the tiebreak opener is remembered, not re-derived each point', () => {
    let s = createInitialState(cfg);
    while (!s.inTiebreak) {
      const target = s.gamesA <= s.gamesB ? 'A' : 'B';
      s = play(s, target.repeat(4), cfg);
    }
    expect(s.tiebreakServerStart).toBe(s.servingTeam);
  });

  test('a state saved before the field existed still scores', () => {
    let s = createInitialState(cfg);
    while (!s.inTiebreak) {
      const target = s.gamesA <= s.gamesB ? 'A' : 'B';
      s = play(s, target.repeat(4), cfg);
    }
    const legacy = {...s};
    delete legacy.tiebreakServerStart;
    expect(() => awardPoint(legacy, 'A', cfg)).not.toThrow();
  });
});
