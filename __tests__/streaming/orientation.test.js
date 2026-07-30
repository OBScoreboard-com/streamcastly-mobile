import {
  ORIENTATION,
  orientationOf,
  isPortrait,
  videoDimensions,
  aspectFor,
  frameHeight,
  screenOrientation,
  orientationNotice,
} from '../../src/features/streaming/orientation';

// Orientation is DERIVED from the encoded frame size rather than stored beside
// it, so these pin the derivation. If it ever disagreed with the dimensions
// actually handed to the encoder, the overlay would composite stretched.
describe('orientationOf', () => {
  test('taller than wide is portrait, otherwise landscape', () => {
    expect(orientationOf(720, 1280)).toBe(ORIENTATION.PORTRAIT);
    expect(orientationOf(1280, 720)).toBe(ORIENTATION.LANDSCAPE);
  });

  test('square and equal frames fall back to landscape, never undefined', () => {
    expect(orientationOf(1080, 1080)).toBe(ORIENTATION.LANDSCAPE);
  });

  test('tolerates string dimensions coming back from storage', () => {
    expect(isPortrait('720', '1280')).toBe(true);
    expect(isPortrait('1280', '720')).toBe(false);
  });
});

describe('videoDimensions', () => {
  const HD = {width: 1280, height: 720};

  test('portrait transposes the frame — same pixels, not a smaller one', () => {
    expect(videoDimensions(HD, ORIENTATION.PORTRAIT)).toEqual({width: 720, height: 1280});
    expect(videoDimensions(HD, ORIENTATION.LANDSCAPE)).toEqual({width: 1280, height: 720});
  });

  test('is idempotent — re-applying an orientation never double-swaps', () => {
    const p = videoDimensions(HD, ORIENTATION.PORTRAIT);
    expect(videoDimensions(p, ORIENTATION.PORTRAIT)).toEqual(p);
    const l = videoDimensions(p, ORIENTATION.LANDSCAPE);
    expect(videoDimensions(l, ORIENTATION.LANDSCAPE)).toEqual(HD);
  });

  test('round-trips through orientationOf', () => {
    for (const o of [ORIENTATION.PORTRAIT, ORIENTATION.LANDSCAPE]) {
      const {width, height} = videoDimensions(HD, o);
      expect(orientationOf(width, height)).toBe(o);
    }
  });
});

describe('frame geometry', () => {
  test('aspect inverts between orientations', () => {
    expect(aspectFor(ORIENTATION.LANDSCAPE)).toBeCloseTo(16 / 9);
    expect(aspectFor(ORIENTATION.PORTRAIT)).toBeCloseTo(9 / 16);
  });

  test('an unknown orientation degrades to landscape rather than NaN', () => {
    expect(aspectFor(undefined)).toBeCloseTo(16 / 9);
    expect(frameHeight(960, undefined)).toBe(540);
  });

  // The canvas is burned edge-to-edge by native ("fill"), so its aspect has to
  // match the encoded video exactly or the composite stretches.
  test('canvas height matches the encoded aspect in both orientations', () => {
    expect(frameHeight(960, ORIENTATION.LANDSCAPE)).toBe(540);
    expect(frameHeight(540, ORIENTATION.PORTRAIT)).toBe(960);
  });
});

describe('navigation + copy', () => {
  test('maps to the react-native-screens orientation option', () => {
    expect(screenOrientation(ORIENTATION.PORTRAIT)).toBe('portrait');
    expect(screenOrientation(ORIENTATION.LANDSCAPE)).toBe('landscape');
    expect(screenOrientation(undefined)).toBe('landscape');
  });

  test('the pre-flight notice names the orientation it is about to lock', () => {
    expect(orientationNotice(ORIENTATION.PORTRAIT).title).toMatch(/portrait/i);
    expect(orientationNotice(ORIENTATION.LANDSCAPE).title).toMatch(/landscape/i);
    expect(orientationNotice(ORIENTATION.PORTRAIT).detail).toMatch(/cannot be rotated/i);
  });
});
