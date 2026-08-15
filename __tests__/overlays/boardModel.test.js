import {boardCells, reserveCells} from '../../src/components/scoreboards/boardModel';

// `columns` is the sport-neutral board model from scoring/index.js#toBoard:
// finished units first, the in-progress one last.

describe('boardCells — tennis-style (showPoints)', () => {
  test('the final cell carries the live point, not the games', () => {
    const {cells, finalA, finalB} = boardCells({
      // set 1 finished 6-4; the current set stands at 3-2
      columns: [
        {a: 6, b: 4},
        {a: 3, b: 2, current: true},
      ],
      pointsA: '40',
      pointsB: '30',
      showPoints: true,
    });
    expect(cells).toEqual([
      {a: 6, b: 4},
      {a: 3, b: 2, current: true},
    ]);
    expect([finalA, finalB]).toEqual(['40', '30']);
  });

  test('Ad renders as itself — the point is a label, not a number', () => {
    const {finalA} = boardCells({
      columns: [{a: 0, b: 0, current: true}],
      pointsA: 'Ad',
      pointsB: '40',
      showPoints: true,
    });
    expect(finalA).toBe('Ad');
  });

  test('at the start of a match the games cell shows 0-0, not blank', () => {
    const {cells} = boardCells({
      columns: [{a: 0, b: 0, current: true}],
      pointsA: '0',
      pointsB: '0',
      showPoints: true,
    });
    expect(cells).toHaveLength(2);
    expect(cells[cells.length - 1]).toEqual({a: 0, b: 0, current: true});
  });

  test('only the two most recent columns are shown on a three-set match', () => {
    const {cells} = boardCells({
      columns: [
        {a: 6, b: 1},
        {a: 4, b: 6},
        {a: 2, b: 2, current: true},
      ],
      pointsA: '15',
      pointsB: '0',
      showPoints: true,
    });
    expect(cells).toEqual([
      {a: 4, b: 6},
      {a: 2, b: 2, current: true},
    ]);
  });
});

describe('boardCells — rally sports (no point tier)', () => {
  test('the final cell carries the live rally score', () => {
    const {cells, finalA, finalB} = boardCells({
      columns: [
        {a: 21, b: 18},
        {a: 11, b: 7, current: true},
      ],
      showPoints: false,
    });
    // Finished games only — the live game belongs in the final cell.
    expect(cells).toEqual([{a: 21, b: 18}, {a: 0, b: 0}]);
    expect([finalA, finalB]).toEqual(['11', '7']);
  });

  test('finished games fill left to right', () => {
    const {cells} = boardCells({
      columns: [
        {a: 21, b: 18},
        {a: 19, b: 21},
        {a: 5, b: 3, current: true},
      ],
      showPoints: false,
    });
    expect(cells).toEqual([
      {a: 21, b: 18},
      {a: 19, b: 21},
    ]);
  });

  test('game one shows empty cells rather than stray zeros in the final slot', () => {
    const {cells, finalA, finalB} = boardCells({
      columns: [{a: 0, b: 0, current: true}],
      showPoints: false,
    });
    expect(cells).toEqual([{a: 0, b: 0}, {a: 0, b: 0}]);
    expect([finalA, finalB]).toEqual(['0', '0']);
  });
});

describe('boardCells — degenerate input', () => {
  test('an empty column list still yields two cells', () => {
    const {cells} = boardCells({columns: [], showPoints: false});
    expect(cells).toHaveLength(2);
  });

  test('a missing column list does not throw', () => {
    expect(() => boardCells({showPoints: true, pointsA: '0', pointsB: '0'})).not.toThrow();
  });
});

// How wide a board's canvas is, in score boxes. The Pickleball family used to
// reserve by taking Math.max with the width of the ART it was ported from —
// room for about six boxes — so a best-of-3 padel board carried a quarter of
// its canvas as dead space, which is what the placement editor measured.
describe('reserveCells', () => {
  test('table tennis is always two boxes, whatever the format', () => {
    expect(reserveCells('wonAndLive', 3)).toBe(2);
    expect(reserveCells('wonAndLive', 7)).toBe(2);
  });

  test('padel/tennis reserve every set plus the live point cell', () => {
    expect(reserveCells('frames', 3)).toBe(4);
    expect(reserveCells('frames', 5)).toBe(6);
  });

  test('a decided match drops the point cell rather than leaving a gap', () => {
    expect(reserveCells('frames', 3, true)).toBe(3);
  });

  test('rally sports reserve one box per game', () => {
    expect(reserveCells('perGame', 3)).toBe(3);
    expect(reserveCells('perGame', 5)).toBe(5);
  });

  // A board is sized from this, so a zero would collapse the canvas and a
  // missing value must land on the common format rather than on nothing.
  test('junk falls back to a best-of-3 shape', () => {
    expect(reserveCells('perGame', undefined)).toBe(3);
    expect(reserveCells('perGame', 0)).toBe(3);
    expect(reserveCells('frames', null)).toBe(4);
  });
});
