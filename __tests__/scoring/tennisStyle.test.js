import {
  awardPoint,
  createInitialState,
  defaultConfig,
  displayPoints,
  TEAM,
} from '../../src/features/streaming/scoring/tennisStyle';
import {getSport, toBoard} from '../../src/features/streaming/scoring';

// tennisStyle re-exports the padel engine (see tennisStyle.js). These tests
// assert the alias is wired up and that the sport registry drives both padel
// and tennis through it.

function play(state, sequence, config = defaultConfig()) {
  return sequence.split('').reduce((s, ch) => {
    if (ch === 'A' || ch === 'B') return awardPoint(s, ch, config);
    return s;
  }, state);
}

describe('tennisStyle alias', () => {
  test('exposes the padel engine surface', () => {
    expect(typeof awardPoint).toBe('function');
    expect(typeof createInitialState).toBe('function');
    let s = play(createInitialState(), 'AAAA');
    expect(s.gamesA).toBe(1);
    expect(displayPoints(s).pointsA).toBe('0');
  });
});

describe('sport registry → toBoard', () => {
  test('padel and tennis both resolve to the tennis-style engine', () => {
    expect(getSport('padel').engine.awardPoint).toBe(awardPoint);
    expect(getSport('tennis').engine.awardPoint).toBe(awardPoint);
  });

  test('toBoard exposes a points pill for tennis-style sports', () => {
    const cfg = defaultConfig();
    let s = play(createInitialState(cfg), 'AAB'); // 30-15
    const board = toBoard('padel', s, cfg);
    expect(board.points).toEqual({pointsA: '30', pointsB: '15'});
    expect(board.columns[board.columns.length - 1].current).toBe(true);
  });

  test('toBoard suppresses the points pill for rally sports', () => {
    const badminton = getSport('badminton');
    const cfg = badminton.engine.defaultConfig(badminton.config);
    let s = badminton.engine.createInitialState(cfg);
    s = badminton.engine.awardPoint(s, TEAM.A, cfg);
    const board = toBoard('badminton', s, cfg);
    expect(board.points).toBeNull();
    expect(board.columns[board.columns.length - 1]).toEqual({a: 1, b: 0, current: true});
  });
});
