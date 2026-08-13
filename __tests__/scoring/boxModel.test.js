import {SPORTS, toBoard, sampleScoreContext} from '../../src/features/streaming/scoring';

/**
 * The SCORE BOXES each sport's overlays draw.
 *
 * The web drives its Pickleball-family boards (Snow Blue Tier / Aqua Slate /
 * Red Classic) straight off `tennisCurrentScore`, whose shape is different for
 * every sport that shares those boards. Mobile fed all three the same
 * `columns` array, which is why:
 *   • a padel board never drew the live 15/30/40 — `columns` stops at the
 *     current SET, so the point had nowhere to go;
 *   • a table-tennis board grew one box per game where the web draws two;
 *   • every sport repeated its last column once the match was decided, because
 *     the engines leave the deciding set/game in BOTH setHistory and the live
 *     fields.
 * These pin all three.
 */

// Award `seq` (a string of A/B) through the sport's engine.
function play(sport, seq, overrides = {}) {
  const meta = SPORTS[sport];
  const config = meta.engine.defaultConfig({...meta.config, ...overrides});
  let s = meta.engine.createInitialState(config);
  for (const ch of seq) s = meta.engine.awardPoint(s, ch, config);
  return {state: s, config};
}

const board = (sport, seq, overrides) => {
  const {state, config} = play(sport, seq, overrides);
  return {...toBoard(sport, state, config), state};
};

describe('the box model each sport reports', () => {
  test('padel/tennis end with a LIVE POINT box the columns do not carry', () => {
    // 40-30 in the opening game of the opening set.
    const b = board('padel', 'AAABB');
    expect(b.boxModel).toBe('frames');
    expect(b.columns).toEqual([{a: 0, b: 0, current: true}]);
    // …[current set games][live point], exactly the web's frame list.
    expect(b.cells).toEqual([
      {a: 0, b: 0, current: true},
      {a: '40', b: '30'},
    ]);
  });

  test('padel keeps a box per finished set in front of those two', () => {
    // Take the first set 4-0 at the short format, then start the next game.
    const b = board('padel', 'AAAA'.repeat(4) + 'A', {firstToGames: 4});
    expect(b.cells.slice(0, -2)).toEqual([{a: 4, b: 0}]);
    expect(b.cells[b.cells.length - 1]).toEqual({a: '15', b: '0'});
  });

  test('badminton/pickleball draw one box per game, the last being live', () => {
    const b = board('badminton', 'A'.repeat(21) + 'AB');
    expect(b.boxModel).toBe('perGame');
    expect(b.cells).toEqual([
      {a: 21, b: 0},
      {a: 1, b: 1, current: true},
    ]);
  });

  test('table tennis draws exactly two boxes — games won, then live points', () => {
    const b = board('tabletennis', 'A'.repeat(11) + 'AAB');
    expect(b.boxModel).toBe('wonAndLive');
    expect(b.cells).toEqual([
      {a: 1, b: 0},
      {a: '2', b: '1'},
    ]);
  });

  test('table tennis stays at two boxes however many games are played', () => {
    const gameA = 'A'.repeat(11);
    const b = board('tabletennis', gameA + 'B'.repeat(11), {gamesToWin: 3});
    expect(b.cells).toHaveLength(2);
    expect(b.cells[0]).toEqual({a: 1, b: 1});
  });
});

describe('a decided match has no in-progress column', () => {
  test('padel does not repeat its final set', () => {
    // 4-0 4-0 at the short format and best-of-3 → match over.
    const b = board('padel', 'AAAA'.repeat(8), {firstToGames: 4});
    expect(b.state.matchOver).toBe(true);
    expect(b.columns).toEqual([{a: 4, b: 0}, {a: 4, b: 0}]);
    // …and the live point box is gone too: the web pops both trailing frames.
    expect(b.cells).toEqual(b.columns);
  });

  test('badminton does not repeat its deciding game', () => {
    const b = board('badminton', ('A'.repeat(21)).repeat(2));
    expect(b.state.matchOver).toBe(true);
    expect(b.columns).toEqual([{a: 21, b: 0}, {a: 21, b: 0}]);
  });

  test('a match still in progress keeps its live column', () => {
    const b = board('badminton', 'A'.repeat(21) + 'AB');
    expect(b.state.matchOver).toBe(false);
    expect(b.columns[b.columns.length - 1].current).toBe(true);
  });
});

describe('preview samples use the same box model as the live board', () => {
  for (const sport of Object.keys(SPORTS)) {
    test(sport, () => {
      const {board: b, display, score} = sampleScoreContext(sport);
      expect(b.boxModel).toBe(SPORTS[sport].boxModel);
      expect(b.cells.length).toBeGreaterThan(0);
      expect(display).toBeTruthy();
      expect(score.servingTeam).toBe('A');
      if (b.boxModel === 'wonAndLive') expect(b.cells).toHaveLength(2);
    });
  }
});
