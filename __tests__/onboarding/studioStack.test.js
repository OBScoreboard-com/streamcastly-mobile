import {
  defaultScoringFor,
  seedStack,
  addFromLibrary,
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
      catalogId: 'broadcast-pro-dark',
      visible: true,
    });
    expect(stack[0].instanceId).toBeTruthy();
  });

  test('null sport falls back to padel default board', () => {
    expect(seedStack(null)[0].catalogId).toBe('broadcast-pro-dark');
  });
});

describe('addFromLibrary', () => {
  test('scoreboard add swaps the existing board layer in place', () => {
    const stack = seedStack('padel');
    const next = addFromLibrary(stack, 'broadcast-pro-violet');
    expect(next).toHaveLength(1);
    expect(next[0].catalogId).toBe('broadcast-pro-violet');
    // Instance identity preserved — swap, not recreate.
    expect(next[0].instanceId).toBe(stack[0].instanceId);
  });

  test('scoreboard add on a board-less stack creates the board at the front', () => {
    const title = addFromLibrary([], 'live-in', 'broadcast-pro-dark');
    const noBoard = title.filter(o => o.category !== 'scoreboard');
    const next = addFromLibrary(noBoard, 'broadcast-pro-violet');
    expect(next[0].category).toBe('scoreboard');
    expect(next[0].catalogId).toBe('broadcast-pro-violet');
  });

  test('non-scoreboard add appends to a non-empty stack', () => {
    const stack = seedStack('padel');
    const next = addFromLibrary(stack, 'live-in');
    expect(next).toHaveLength(2);
    expect(next[0].category).toBe('scoreboard');
    expect(next[1].catalogId).toBe('live-in');
  });

  test('first non-board layer on an empty stack seeds the scoreboard beneath', () => {
    const next = addFromLibrary([], 'live-in', 'broadcast-pro-violet');
    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({
      category: 'scoreboard',
      catalogId: 'broadcast-pro-violet',
    });
    expect(next[1].catalogId).toBe('live-in');
  });

  test('no fallback board id (common stream) never auto-seeds a scoreboard', () => {
    const next = addFromLibrary([], 'live-in', null);
    expect(next).toHaveLength(1);
    expect(next[0].catalogId).toBe('live-in');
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
    expect(next[0].catalogId).toBe('broadcast-pro-dark');
  });

  test('keeps sport-neutral layers', () => {
    const stack = addFromLibrary(seedStack('padel'), 'live-in');
    const next = applySportChange(stack, 'badminton');
    expect(next.map(o => o.catalogId)).toContain('live-in');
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
