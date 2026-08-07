import {
  defaultScoringFor,
  seedStack,
  addFromLibrary,
  removeFromLibrary,
  applySportChange,
} from '../../src/features/onboarding/studioStack';

describe('defaultScoringFor', () => {
  test('tennis-style sports carry goldenPoint/setsToWin', () => {
    expect(defaultScoringFor('padel')).toMatchObject({
      goldenPoint: false,
      setsToWin: 2,
    });
    expect(defaultScoringFor('tennis')).toMatchObject({setsToWin: 2});
  });

  test('rally sports carry rally keys and NO tennis keys', () => {
    const cfg = defaultScoringFor('badminton');
    expect(cfg).toMatchObject({pointsToWin: 21, winBy: 2, gamesToWin: 2});
    expect(cfg).not.toHaveProperty('goldenPoint');
    expect(cfg).not.toHaveProperty('setsToWin');
  });

  test('unknown sport falls back to padel', () => {
    expect(defaultScoringFor('cricket')).toEqual(defaultScoringFor('padel'));
  });

  test('returns a fresh object each call (no shared mutation)', () => {
    const a = defaultScoringFor('padel');
    a.goldenPoint = true;
    expect(defaultScoringFor('padel').goldenPoint).toBe(false);
  });
});

describe('seedStack', () => {
  test('seeds one scoreboard layer with the sport default board', () => {
    const stack = seedStack('tennis');
    expect(stack).toHaveLength(1);
    expect(stack[0]).toMatchObject({
      category: 'scoreboard',
      catalogId: 'tennis-blue',
      visible: true,
    });
    expect(stack[0].instanceId).toBeTruthy();
  });

  test('null sport falls back to padel default board', () => {
    expect(seedStack(null)[0].catalogId).toBe('snow-blue-tier');
  });
});

describe('removeFromLibrary', () => {
  test('clears a non-board layer', () => {
    const stack = addFromLibrary(seedStack('padel'), 'counter-livein');
    const next = removeFromLibrary(stack, 'counter-livein');
    expect(next).toHaveLength(1);
    expect(next[0].category).toBe('scoreboard');
  });

  test('clears EVERY instance of the id, so the library tile stops reading as added', () => {
    const base = seedStack('padel');
    const twice = [...base, ...addFromLibrary([], 'counter-livein', null)];
    expect(twice.filter(o => o.catalogId === 'counter-livein')).toHaveLength(1);
    const dup = [...twice, {...twice[1], instanceId: 'dup'}];
    expect(removeFromLibrary(dup, 'counter-livein').every(o => o.catalogId !== 'counter-livein')).toBe(
      true,
    );
  });

  test('refuses to remove the LAST scoreboard — a stream must keep a board', () => {
    const stack = addFromLibrary(seedStack('padel'), 'counter-livein');
    const boardId = stack[0].catalogId;
    expect(removeFromLibrary(stack, boardId)).toBe(stack);
  });

  test('a board-less stack (common stream) is not forced to grow one', () => {
    const stack = addFromLibrary([], 'counter-livein', null);
    expect(removeFromLibrary(stack, 'counter-livein')).toEqual([]);
  });

  test('an id that is not in the stack leaves it alone', () => {
    const stack = seedStack('padel');
    expect(removeFromLibrary(stack, 'not-a-real-id')).toEqual(stack);
  });
});

describe('addFromLibrary', () => {
  test('scoreboard add swaps the existing board layer in place', () => {
    const stack = seedStack('padel');
    const next = addFromLibrary(stack, 'aqua-slate');
    expect(next).toHaveLength(1);
    expect(next[0].catalogId).toBe('aqua-slate');
    // Instance identity preserved — swap, not recreate.
    expect(next[0].instanceId).toBe(stack[0].instanceId);
  });

  test('scoreboard add on a board-less stack creates the board at the front', () => {
    const title = addFromLibrary([], 'counter-livein', 'snow-blue-tier');
    const noBoard = title.filter(o => o.category !== 'scoreboard');
    const next = addFromLibrary(noBoard, 'aqua-slate');
    expect(next[0].category).toBe('scoreboard');
    expect(next[0].catalogId).toBe('aqua-slate');
  });

  test('non-scoreboard add appends to a non-empty stack', () => {
    const stack = seedStack('padel');
    const next = addFromLibrary(stack, 'counter-livein');
    expect(next).toHaveLength(2);
    expect(next[0].category).toBe('scoreboard');
    expect(next[1].catalogId).toBe('counter-livein');
  });

  test('first non-board layer on an empty stack seeds the scoreboard beneath', () => {
    const next = addFromLibrary([], 'counter-livein', 'aqua-slate');
    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({
      category: 'scoreboard',
      catalogId: 'aqua-slate',
    });
    expect(next[1].catalogId).toBe('counter-livein');
  });

  test('no fallback board id (common stream) never auto-seeds a scoreboard', () => {
    const next = addFromLibrary([], 'counter-livein', null);
    expect(next).toHaveLength(1);
    expect(next[0].catalogId).toBe('counter-livein');
  });

  test('unknown catalog id is a no-op', () => {
    const stack = seedStack('padel');
    expect(addFromLibrary(stack, 'does-not-exist')).toBe(stack);
  });
});

describe('applySportChange', () => {
  test('swaps the board layer to the new sport default', () => {
    const stack = addFromLibrary(seedStack('padel'), 'padel-fullscreen');
    const next = applySportChange(stack, 'tennis');
    expect(next[0].category).toBe('scoreboard');
    expect(next[0].catalogId).toBe('tennis-blue');
  });

  test('keeps sport-neutral layers', () => {
    const stack = addFromLibrary(seedStack('padel'), 'counter-livein');
    const next = applySportChange(stack, 'badminton');
    expect(next.map(o => o.catalogId)).toContain('counter-livein');
  });

  test('drops layers whose catalog item no longer exists', () => {
    const stack = [
      ...seedStack('padel'),
      {instanceId: 'stale-1', catalogId: 'gone', category: 'title'},
    ];
    const next = applySportChange(stack, 'tennis');
    expect(next.find(o => o.instanceId === 'stale-1')).toBeUndefined();
  });
});
