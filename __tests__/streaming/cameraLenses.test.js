import {deriveLensStops, formatLens} from '../../src/features/streaming/cameraLenses';

describe('deriveLensStops', () => {
  it('falls back to a single 1x when capabilities are unknown', () => {
    // The old screen hardcoded [1, 2] here, which claimed a 2x lens on phones
    // that do not have one.
    expect(deriveLensStops(null)).toEqual([1]);
    expect(deriveLensStops(undefined)).toEqual([1]);
  });

  it('uses the optical stops iOS reports verbatim', () => {
    expect(deriveLensStops({lenses: [0.5, 1, 2]})).toEqual([0.5, 1, 2]);
  });

  it('rounds iOS switch-over factors to one decimal', () => {
    // virtualDeviceSwitchOverVideoZoomFactors are not always round numbers.
    expect(deriveLensStops({lenses: [0.5, 1, 2.0000001, 5.04]})).toEqual([0.5, 1, 2, 5]);
  });

  it('ignores a single-entry lens list and falls through to the range', () => {
    // One "stop" is not a lens picker; the range is more informative.
    expect(deriveLensStops({lenses: [1], minZoom: 1, maxZoom: 4})).toEqual([1, 2, 3]);
  });

  it('synthesises stops from an Android zoom range', () => {
    expect(deriveLensStops({minZoom: 1, maxZoom: 1})).toEqual([1]);
    expect(deriveLensStops({minZoom: 1, maxZoom: 2})).toEqual([1, 2]);
    expect(deriveLensStops({minZoom: 1, maxZoom: 8})).toEqual([1, 2, 3, 5]);
  });

  it('surfaces an ultra-wide when the range dips below 1', () => {
    expect(deriveLensStops({minZoom: 0.5, maxZoom: 5})).toEqual([0.5, 1, 2, 3]);
  });

  it('does not invent an ultra-wide from a marginally sub-1 minimum', () => {
    // Some devices report 0.9-ish as a digital artefact, not a real lens.
    expect(deriveLensStops({minZoom: 0.9, maxZoom: 2})).toEqual([1, 2]);
  });

  it('never returns more than four stops', () => {
    expect(deriveLensStops({minZoom: 0.5, maxZoom: 100})).toHaveLength(4);
    expect(deriveLensStops({lenses: [0.5, 1, 2, 5, 10]})).toHaveLength(4);
  });
});

describe('formatLens', () => {
  it('drops trailing zeros on whole factors', () => {
    expect(formatLens(1)).toBe('1×');
    expect(formatLens(0.5)).toBe('0.5×');
    expect(formatLens(2)).toBe('2×');
  });
});
