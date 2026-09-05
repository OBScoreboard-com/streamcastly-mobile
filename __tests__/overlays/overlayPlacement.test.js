import {
  anchorOf,
  clampFreePosition,
  clampScale,
  commitPlacement,
  fitScale,
  isFreePosition,
  placementKey,
  placementOf,
  placementPatch,
  snapToCenter,
  stepPlacement,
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

  test('without a size, a layer cannot be dragged off the frame corner', () => {
    expect(clampFreePosition({x: 5, y: 5})).toEqual({x: 1, y: 1});
    expect(clampFreePosition({x: -3, y: -3})).toEqual({x: 0, y: 0});
  });

  test('an in-frame position passes through untouched', () => {
    expect(clampFreePosition({x: 0.3, y: 0.8})).toEqual({x: 0.3, y: 0.8});
  });

  // The size is what turns a corner check into real containment: a quarter-width
  // graphic must stop with its FAR edge on the frame, not its near one.
  test('a sized layer is held wholly inside the frame', () => {
    const size = {w: 0.25, h: 0.2};
    expect(clampFreePosition({x: 5, y: 5}, size)).toEqual({x: 0.75, y: 0.8});
    expect(clampFreePosition({x: -3, y: -3}, size)).toEqual({x: 0, y: 0});
    expect(clampFreePosition({x: 0.5, y: 0.5}, size)).toEqual({x: 0.5, y: 0.5});
  });

  // A full-bleed board is exactly frame width: no position fits it with room to
  // spare, and the range must collapse to 0 rather than invert into nothing.
  test('a layer as large as the frame is pinned, not unclamped', () => {
    expect(clampFreePosition({x: 0.4, y: 0.4}, {w: 1, h: 1})).toEqual({x: 0, y: 0});
  });

  // Bigger than the frame: it may be panned between covering one edge and the
  // other, but never far enough to open a gap at either.
  test('a layer larger than the frame may be panned but never leaves a gap', () => {
    const size = {w: 1.5, h: 1.2};
    expect(clampFreePosition({x: 0.2, y: 0.2}, size)).toEqual({x: 0, y: 0});
    const panned = clampFreePosition({x: -5, y: -5}, size);
    expect(panned.x).toBeCloseTo(-0.5);
    expect(panned.y).toBeCloseTo(-0.2);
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

  test('a caller-supplied ceiling wins over the global maximum', () => {
    expect(clampScale(99, 1.4)).toBe(1.4);
    // …but can never be pushed below the floor, whatever it is handed.
    expect(clampScale(1, 0.1)).toBe(MIN_OVERLAY_SCALE);
  });
});

// The pinch used to run to 200% however wide the art already was, which is how
// a half-frame scoreboard ended up a frame and a half wide with its right half
// outside the picture the viewer receives.
describe('fitScale', () => {
  const frame = {frameW: 400, frameH: 225};

  test('a half-frame board stops when it fills the frame, not at 200%', () => {
    expect(fitScale({width: 200, height: 50, ...frame})).toBeCloseTo(2);
    expect(fitScale({width: 250, height: 50, ...frame})).toBeCloseTo(1.6);
  });

  test('the ceiling is the same whichever scale it is measured at', () => {
    // 250px at 100% and 375px at 150% are the same graphic.
    expect(fitScale({width: 375, height: 75, scale: 1.5, ...frame})).toBeCloseTo(
      fitScale({width: 250, height: 50, ...frame}),
    );
  });

  test('height limits a tall graphic even when its width has room', () => {
    expect(fitScale({width: 100, height: 150, ...frame})).toBeCloseTo(1.5);
  });

  test('an anchored layer is capped inside the frame padding', () => {
    expect(fitScale({width: 200, height: 50, pad: 20, ...frame})).toBeCloseTo(1.8);
  });

  test('a full-bleed art is still placeable at its own size', () => {
    // Exactly frame width, and padded: the arithmetic says 0.9, but shrinking a
    // card the operator has not touched is worse than letting it fill the frame.
    expect(fitScale({width: 400, height: 225, pad: 20, ...frame})).toBe(1);
  });

  test('a stack saved oversized is not shrunk the moment it is touched', () => {
    expect(fitScale({width: 500, height: 100, scale: 2, ...frame})).toBe(2);
  });

  test('an unmeasured layer falls back to the global maximum, not to zero', () => {
    expect(fitScale({width: 0, height: 0, ...frame})).toBe(MAX_OVERLAY_SCALE);
    expect(fitScale({width: 200, height: 50, frameW: 0, frameH: 0})).toBe(MAX_OVERLAY_SCALE);
  });
});

// The drag-and-pinch placement editor (OverlayPlacementEditor) commits through
// this, and it is the one piece of that screen whose mistakes only surface on a
// live broadcast: a graphic that looked right under the finger and burns in
// somewhere else.
describe('commitPlacement', () => {
  const frame = {frameW: 400, frameH: 225};
  const layer = {origin: {x: 100, y: 50}, size: {width: 80, height: 40}};

  test('a pure drag moves the layer by exactly the finger travel', () => {
    const {position, scale} = commitPlacement({...layer, ...frame, dx: 40, dy: -20});
    expect(scale).toBe(1);
    expect(position.x).toBeCloseTo(140 / 400);
    expect(position.y).toBeCloseTo(30 / 225);
  });

  test('a pinch keeps the layer CENTRED where it was', () => {
    // Doubling an 80x40 layer at (100,50) — centre (140,70) — must leave the
    // centre alone, so the corner moves out by half the growth on each axis.
    const {position, scale} = commitPlacement({...layer, ...frame, ratio: 2});
    expect(scale).toBe(2);
    expect(position.x * 400).toBeCloseTo(60); // 140 - 160/2
    expect(position.y * 225).toBeCloseTo(30); // 70  - 80/2
  });

  test('scale is clamped, and the centre follows the CLAMPED size', () => {
    // A wild pinch stops at the maximum; if the centre maths used the raw ratio
    // instead, the layer would land off to one side of where it was released.
    const {position, scale} = commitPlacement({...layer, ...frame, ratio: 50});
    expect(scale).toBe(MAX_OVERLAY_SCALE);
    const grown = {w: 80 * MAX_OVERLAY_SCALE, h: 40 * MAX_OVERLAY_SCALE};
    expect(position.x * 400).toBeCloseTo(140 - grown.w / 2);
    expect(position.y * 225).toBeCloseTo(70 - grown.h / 2);
  });

  test('a pinch from an already-resized layer is relative, not absolute', () => {
    const {scale} = commitPlacement({...layer, ...frame, startScale: 0.8, ratio: 1.5});
    expect(scale).toBeCloseTo(1.2);
  });

  // The FAR edge is what stops, not the near one. An 80x40 layer in a 400x225
  // frame can reach x = 1 - 80/400 and y = 1 - 40/225 and no further — dragged
  // any harder it would hang outside the picture a viewer actually receives.
  test('dragging past the edge stops with the layer still wholly in frame', () => {
    const {position} = commitPlacement({...layer, ...frame, dx: 9999, dy: 9999});
    expect(position.x).toBeCloseTo(1 - 80 / 400);
    expect(position.y).toBeCloseTo(1 - 40 / 225);
  });

  // The gesture refuses to DRAW past the layer's own fit; the commit must not
  // then store a size the finger never saw.
  test('the layer ceiling caps the committed scale', () => {
    const {scale, position} = commitPlacement({
      ...layer,
      ...frame,
      ratio: 50,
      maxScale: 1.6,
    });
    expect(scale).toBeCloseTo(1.6);
    // …and the centre maths follows the capped size, as it does at the global
    // maximum: the layer stays where it was released.
    expect(position.x * 400).toBeCloseTo(140 - (80 * 1.6) / 2);
  });

  // Growing a layer that is already against an edge must push it back INTO the
  // frame rather than letting the extra size spill out of it.
  test('a pinch at the edge keeps the grown layer inside the frame', () => {
    const {position, scale} = commitPlacement({
      ...layer,
      ...frame,
      dx: 9999,
      dy: 9999,
      ratio: 2,
    });
    expect(position.x).toBeCloseTo(1 - (80 * scale) / 400);
    expect(position.y).toBeCloseTo(1 - (40 * scale) / 225);
  });

  test('a drag that lands near the middle snaps onto it, per axis', () => {
    // Layer 80×40, centre starts at (140, 70). Frame centre is (200, 112.5).
    // 55px right / 40px down lands the centre at (195, 110) — inside the snap
    // window on BOTH axes — so release locks dead centre, not "almost".
    const {position} = commitPlacement({...layer, ...frame, dx: 55, dy: 40});
    expect(position.x * 400).toBeCloseTo(200 - 40);
    expect(position.y * 225).toBeCloseTo(112.5 - 20);
  });
});

describe('snapToCenter', () => {
  const size = {w: 0.2, h: 0.1};

  test('near the vertical midline snaps X only', () => {
    expect(snapToCenter({x: 0.38, y: 0.2}, size)).toEqual({x: 0.4, y: 0.2});
  });

  test('near the horizontal midline snaps Y only', () => {
    expect(snapToCenter({x: 0.1, y: 0.43}, size)).toEqual({x: 0.1, y: 0.45});
  });

  test('near both midlines is dead centre', () => {
    expect(snapToCenter({x: 0.38, y: 0.43}, size)).toEqual({x: 0.4, y: 0.45});
  });

  test('far from either midline is left alone', () => {
    expect(snapToCenter({x: 0.1, y: 0.2}, size)).toEqual({x: 0.1, y: 0.2});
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

// THE −/+ BUTTONS. They used to write a scale and nothing else, which walked a
// dragged graphic out of the broadcast frame one tap at a time: a stored
// position is the layer's TOP-LEFT, and the art grows right and down from it.
describe('stepPlacement', () => {
  const frame = {frameW: 400, frameH: 225};
  const size = {width: 80, height: 40};
  const free = (x, y, scale = 1) => ({position: {x, y}, scale});

  test('growing a layer in open frame keeps its CENTRE where it was', () => {
    // 80x40 at (100,50) — centre (140,70). At 1.5x it is 120x60, so the corner
    // moves out by half the growth on each axis.
    const patch = stepPlacement({placement: free(100 / 400, 50 / 225), delta: 0.5, size, ...frame});
    expect(patch.scale).toBeCloseTo(1.5);
    expect(patch.position.x * 400).toBeCloseTo(140 - 120 / 2);
    expect(patch.position.y * 225).toBeCloseTo(70 - 60 / 2);
  });

  // The bug: a board parked against the right edge, grown with "+".
  test('growing a layer at the edge pushes it back INTO the frame', () => {
    const atEdge = free(1 - 80 / 400, 1 - 40 / 225);
    const patch = stepPlacement({placement: atEdge, delta: 0.5, size, ...frame});
    const grown = {w: 80 * patch.scale, h: 40 * patch.scale};
    expect(patch.position.x).toBeCloseTo(1 - grown.w / 400);
    expect(patch.position.y).toBeCloseTo(1 - grown.h / 225);
    // …which is to say: still wholly inside the picture.
    expect(patch.position.x * 400 + grown.w).toBeLessThanOrEqual(400.001);
    expect(patch.position.y * 225 + grown.h).toBeLessThanOrEqual(225.001);
  });

  test('the step obeys the layer ceiling, not just the global maximum', () => {
    const patch = stepPlacement({placement: free(0, 0, 1.55), delta: 0.1, cap: 1.6, size, ...frame});
    expect(patch.scale).toBe(1.6);
  });

  test('a scale already at its ceiling writes nothing at all', () => {
    expect(stepPlacement({placement: free(0, 0, 1.6), delta: 0.1, cap: 1.6, size, ...frame})).toBeNull();
    expect(stepPlacement({placement: free(0, 0, MIN_OVERLAY_SCALE), delta: -0.1, size, ...frame})).toBeNull();
  });

  // An anchor is flex-aligned by the compositor, so a bigger one re-hugs the
  // same frame edge on its own. Writing coordinates for it would silently trade
  // that away for a fixed corner.
  test('an anchored layer is resized without being given coordinates', () => {
    const patch = stepPlacement({placement: {position: 'bottom-left'}, delta: 0.1, size, ...frame});
    expect(patch).toEqual({scale: 1.1});
  });

  test('an unmeasured layer still resizes rather than doing nothing', () => {
    const patch = stepPlacement({placement: free(0.9, 0.9), delta: 0.1, ...frame});
    expect(patch.scale).toBeCloseTo(1.1);
    expect(patch.position).toBeUndefined();
  });

  test('shrinking is centred too, so + then − lands back where it started', () => {
    const start = free(100 / 400, 50 / 225);
    const up = stepPlacement({placement: start, delta: 0.5, size, ...frame});
    const down = stepPlacement({
      placement: {position: up.position, scale: up.scale},
      delta: -0.5,
      // Measured AT the grown scale, which is what the editor reports.
      size: {width: 80 * up.scale, height: 40 * up.scale},
      ...frame,
    });
    expect(down.scale).toBeCloseTo(1);
    expect(down.position.x).toBeCloseTo(start.position.x);
    expect(down.position.y).toBeCloseTo(start.position.y);
  });
});

// PLACEMENT IS PER ORIENTATION. A position is a fraction of the broadcast
// frame, and the frame is 16:9 or 9:16 — so the same pair of numbers is two
// different places. Arranging a stack in portrait and turning the phone used to
// move and resize every layer at once.
describe('per-orientation placement', () => {
  const item = {defaultPosition: 'bottom-left'};
  const arranged = {
    position: 'top-right',
    scale: 1.4,
    placements: {portrait: {position: {x: 0.1, y: 0.72}, scale: 1.35}},
  };

  test('orientation names collapse to the two frame shapes', () => {
    expect(placementKey('portrait')).toBe('portrait');
    expect(placementKey('landscape')).toBe('landscape');
    expect(placementKey(undefined)).toBe('landscape');
  });

  test('the arranged orientation gets exactly what was stored', () => {
    expect(placementOf(arranged, 'portrait', item)).toEqual({
      position: {x: 0.1, y: 0.72},
      scale: 1.35,
    });
  });

  // The bug, stated: landscape must NOT inherit the portrait fractions.
  test('the other orientation starts from the catalog default, not the arrangement', () => {
    expect(placementOf(arranged, 'landscape', item)).toEqual({
      position: 'bottom-left',
      scale: 1,
    });
  });

  // Stacks saved before this existed have one arrangement and no `placements`.
  // It is the only thing they have, so it stands in both orientations.
  test('a legacy instance keeps its single arrangement in both orientations', () => {
    const legacy = {position: {x: 0.2, y: 0.8}, scale: 1.2};
    expect(placementOf(legacy, 'portrait', item)).toEqual(placementOf(legacy, 'landscape', item));
    expect(placementOf(legacy, 'landscape', item).position).toEqual({x: 0.2, y: 0.8});
  });

  test('an untouched instance reads as its catalog default in both', () => {
    const fresh = {position: 'bottom-left', scale: 1};
    expect(placementOf(fresh, 'portrait', item).position).toBe('bottom-left');
    expect(placementOf(fresh, 'landscape', item).position).toBe('bottom-left');
  });

  test('missing everything does not throw', () => {
    expect(() => placementOf(undefined, 'landscape', undefined)).not.toThrow();
    expect(placementOf(null, 'landscape', item).scale).toBe(1);
  });

  // The whole promise: arranging one shape leaves the other alone.
  test('writing one orientation does not disturb the other', () => {
    const patch = placementPatch(arranged, 'landscape', {position: {x: 0.5, y: 0.1}, scale: 0.8});
    const next = {...arranged, ...patch};
    expect(placementOf(next, 'landscape', item)).toEqual({
      position: {x: 0.5, y: 0.1},
      scale: 0.8,
    });
    expect(placementOf(next, 'portrait', item)).toEqual({
      position: {x: 0.1, y: 0.72},
      scale: 1.35,
    });
  });

  test('the first write for an instance leaves the other orientation on its default', () => {
    const fresh = {position: 'bottom-left', scale: 1};
    const next = {...fresh, ...placementPatch(fresh, 'portrait', {position: {x: 0.2, y: 0.6}, scale: 1.1})};
    expect(placementOf(next, 'portrait', item).position).toEqual({x: 0.2, y: 0.6});
    expect(placementOf(next, 'landscape', item)).toEqual({position: 'bottom-left', scale: 1});
  });

  test('a stored scale is clamped on the way in and on the way out', () => {
    const next = placementPatch({}, 'landscape', {position: 'top-left', scale: 99});
    expect(next.placements.landscape.scale).toBe(MAX_OVERLAY_SCALE);
    expect(placementOf({placements: {landscape: {position: 'top-left', scale: null}}}, 'landscape', item).scale).toBe(1);
  });
});
