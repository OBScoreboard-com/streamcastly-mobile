import {CHAPTERS, STEPS, chapterProgress} from '../../src/features/onboarding/content';

// content.js pulls its step icons from the components/ui barrel, which reaches
// ThemeContext and therefore AsyncStorage. Same mock as profile.test.js.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The segmented progress bar is derived from STEPS rather than hand-tuned
// percentages, so the thing worth guarding is that the derivation stays
// monotonic — a funnel whose progress goes backwards is worse than no bar.
describe('onboarding chapter progress', () => {
  it('assigns every step to a known chapter', () => {
    for (const step of STEPS) {
      expect(CHAPTERS).toContain(step.ch);
    }
  });

  it('keeps the chapters contiguous in step order', () => {
    const seen = [];
    for (const step of STEPS) {
      if (seen[seen.length - 1] !== step.ch) seen.push(step.ch);
    }
    expect(seen).toEqual(CHAPTERS);
  });

  it('never moves backwards as the user advances', () => {
    let prev = {index: -1, fill: -1};
    for (const step of STEPS) {
      const now = chapterProgress(step.id);
      const advanced =
        now.index > prev.index || (now.index === prev.index && now.fill > prev.fill);
      expect({id: step.id, advanced}).toEqual({id: step.id, advanced: true});
      prev = now;
    }
  });

  it('fills each chapter exactly to 1 on its last step', () => {
    for (const chapter of CHAPTERS) {
      const steps = STEPS.filter(s => s.ch === chapter);
      const last = steps[steps.length - 1];
      expect(chapterProgress(last.id).fill).toBe(1);
    }
  });

  it('ends on the final chapter, complete', () => {
    const last = STEPS[STEPS.length - 1];
    expect(chapterProgress(last.id)).toEqual({index: CHAPTERS.length - 1, fill: 1});
  });

  it('falls back to the start for an unknown step', () => {
    expect(chapterProgress('nope')).toEqual({index: 0, fill: 0});
  });
});
