import {isSwipeLeft} from '../../src/features/streaming/useCameraGestures';

/**
 * The swipe-left rule that opens the overlay picker on both camera screens.
 *
 * The viewfinder's pan responder already owns single-finger drags (it claims on
 * touch START so tap-to-focus works), so this predicate is the ONLY thing
 * separating "open the overlays" from "pull focus to where my finger lifted".
 * Getting it wrong costs the operator a focus pull mid-broadcast, which is why
 * the thresholds are deliberately generous.
 */
describe('isSwipeLeft', () => {
  test('a firm leftward drag counts', () => {
    expect(isSwipeLeft({dx: -90, dy: 4})).toBe(true);
    expect(isSwipeLeft({dx: -56, dy: 0})).toBe(true);
  });

  test('a tap does not — that is tap-to-focus', () => {
    expect(isSwipeLeft({dx: 0, dy: 0})).toBe(false);
    expect(isSwipeLeft({dx: -3, dy: 2})).toBe(false);
  });

  test('a short drag does not', () => {
    expect(isSwipeLeft({dx: -40, dy: 2})).toBe(false);
  });

  test('rightward never counts, however far', () => {
    expect(isSwipeLeft({dx: 200, dy: 0})).toBe(false);
  });

  test('a mostly-vertical drag does not — that is a scroll or a fumble', () => {
    expect(isSwipeLeft({dx: -80, dy: 120})).toBe(false);
    expect(isSwipeLeft({dx: -80, dy: -120})).toBe(false);
  });

  test('a diagonal still counts while it stays clearly horizontal', () => {
    expect(isSwipeLeft({dx: -100, dy: 30})).toBe(true);
  });

  test('a missing gesture object is not a swipe', () => {
    expect(isSwipeLeft()).toBe(false);
    expect(isSwipeLeft({})).toBe(false);
  });
});
