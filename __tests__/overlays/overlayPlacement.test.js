import {
  anchorOf,
  clampFreePosition,
  clampScale,
  isFreePosition,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  scaleOf,
} from '../../src/features/streaming/overlayPosition';
import {
  abbreviateTeamName,
  overlayTeamNames,
} from '../../src/components/overlays/catalog';

describe('free placement vs anchors', () => {
  test('a named anchor is not free placement', () => {
    expect(isFreePosition('bottom-left')).toBe(false);
    expect(anchorOf('bottom-left')).toBe('bottom-left');
  });

  test('a dragged {x, y} is free placement and has no anchor', () => {
    expect(isFreePosition({x: 0.2, y: 0.7})).toBe(true);
    expect(anchorOf({x: 0.2, y: 0.7})).toBeNull();
  });

  test('undefined position (old saved data) reads as an anchor, not a crash', () => {
    expect(isFreePosition(undefined)).toBe(false);
    expect(anchorOf(undefined)).toBeNull();
  });

  test('a layer cannot be dragged fully off-frame', () => {
    expect(clampFreePosition({x: 5, y: 5})).toEqual({x: 1, y: 1});
    expect(clampFreePosition({x: -3, y: -3})).toEqual({x: -0.25, y: -0.25});
  });

  test('an in-frame position passes through untouched', () => {
    expect(clampFreePosition({x: 0.3, y: 0.8})).toEqual({x: 0.3, y: 0.8});
  });
});

describe('scale', () => {
  test('an overlay that was never resized renders at 100%', () => {
    expect(scaleOf({})).toBe(1);
    expect(scaleOf(undefined)).toBe(1);
  });

  test('scale is clamped to the usable range', () => {
    expect(clampScale(99)).toBe(MAX_OVERLAY_SCALE);
    expect(clampScale(0)).toBe(MIN_OVERLAY_SCALE);
  });

  test('junk falls back to 100% rather than collapsing the layer', () => {
    expect(clampScale('big')).toBe(1);
    expect(clampScale(null)).toBe(1);
  });
});

describe('abbreviateTeamName', () => {
  test('three or more words become their initials', () => {
    expect(abbreviateTeamName('Real Club Deportivo')).toBe('RCD');
  });

  test('two words take two letters then one', () => {
    expect(abbreviateTeamName('Ravens United')).toBe('RAU');
  });

  test('a single word is cut to three letters', () => {
    expect(abbreviateTeamName('Barcelona')).toBe('BAR');
  });

  test('empty input stays empty rather than becoming a stray marker', () => {
    expect(abbreviateTeamName('')).toBe('');
    expect(abbreviateTeamName(null)).toBe('');
  });
});

describe('overlayTeamNames', () => {
  const capable = {configs: {hasCustomTeamNames: true, hasAbbreviateTeamNames: true}};

  test('by default an overlay shows the match teams', () => {
    expect(overlayTeamNames(capable, {}, 'Alice', 'Bob')).toEqual({
      teamA: 'Alice',
      teamB: 'Bob',
    });
  });

  test('custom names override the match teams per instance', () => {
    const inst = {useCustomTeamNames: true, teamAName: 'HOME', teamBName: 'AWAY'};
    expect(overlayTeamNames(capable, inst, 'Alice', 'Bob')).toEqual({
      teamA: 'HOME',
      teamB: 'AWAY',
    });
  });

  test('a blank custom name falls back to the match team, not to empty', () => {
    const inst = {useCustomTeamNames: true, teamAName: '', teamBName: 'AWAY'};
    expect(overlayTeamNames(capable, inst, 'Alice', 'Bob').teamA).toBe('Alice');
  });

  test('abbreviation applies on top of custom names', () => {
    const inst = {
      useCustomTeamNames: true,
      teamAName: 'Ravens United',
      abbreviateTeamNames: true,
    };
    expect(overlayTeamNames(capable, inst, 'Alice', 'Bob').teamA).toBe('RAU');
  });

  test('an overlay that declares no name capability ignores the settings', () => {
    const plain = {configs: {}};
    const inst = {useCustomTeamNames: true, teamAName: 'HOME', abbreviateTeamNames: true};
    expect(overlayTeamNames(plain, inst, 'Alice', 'Bob')).toEqual({
      teamA: 'Alice',
      teamB: 'Bob',
    });
  });
});
