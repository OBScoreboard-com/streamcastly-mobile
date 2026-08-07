import {stackHasScoreboard} from '../../src/features/streaming/overlays/stackHash';
import {createOverlayInstance} from '../../src/components/overlays/catalog';
import {SPORTS} from '../../src/features/streaming/scoring';

/**
 * The live screen hides its scoring controls when nothing in the stack renders
 * a score. Without this a sport stream carrying only lower thirds still showed
 * point buttons, undo/redo, the critical-point badge and the manual notice —
 * all driving a number the broadcast never displayed.
 */
const board = () => createOverlayInstance(SPORTS.padel.defaultScoreboardId);
const title = () => createOverlayInstance('web-title-fullscreen-black-gray');

describe('stackHasScoreboard', () => {
  test('true when the stack carries a board', () => {
    expect(stackHasScoreboard([board()])).toBe(true);
  });

  test('false for a stack of graphics only', () => {
    const t = title();
    expect(t).toBeTruthy();
    expect(t.category).not.toBe('scoreboard');
    expect(stackHasScoreboard([t])).toBe(false);
  });

  test('finds a board anywhere in the stack, not just at the front', () => {
    expect(stackHasScoreboard([title(), board()])).toBe(true);
  });

  test('a hidden board still counts — toggling it off must not remove the controls', () => {
    expect(stackHasScoreboard([{...board(), visible: false}])).toBe(true);
  });

  test('an empty or junk stack is false rather than throwing', () => {
    expect(stackHasScoreboard([])).toBe(false);
    expect(stackHasScoreboard()).toBe(false);
    expect(stackHasScoreboard(null)).toBe(false);
    expect(stackHasScoreboard([null, undefined, {}])).toBe(false);
  });

  test('every sport default board satisfies it', () => {
    for (const id of Object.keys(SPORTS)) {
      const inst = createOverlayInstance(SPORTS[id].defaultScoreboardId);
      expect(stackHasScoreboard([inst])).toBe(true);
    }
  });
});
