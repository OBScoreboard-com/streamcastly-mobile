// Short onboarding: two intro slides, stream type, sport (sports only),
// then overlay pick. Chapters drive the segmented progress bar.
export const CHAPTERS = ['intro', 'questions', 'design'];

// Ordered step list. `ch` is the chapter, `q` marks a question step (answer
// auto-advances). A general live stream never sees the sport question.
export const STEPS = [
  {id: 'intro1', ch: 'intro'},
  {id: 'intro2', ch: 'intro'},
  {id: 'q-type', ch: 'questions', q: true},
  {id: 'q-sport', ch: 'questions', q: true},
  {id: 'overlay', ch: 'design'},
];

// How far through the funnel a step sits, as {chapter index, 0–1 fill within
// that chapter}. Derived from STEPS so adding a step never needs a hand-tuned
// percentage kept in sync by hand.
export function chapterProgress(stepId) {
  const step = STEPS.find(s => s.id === stepId);
  if (!step) return {index: 0, fill: 0};
  const index = CHAPTERS.indexOf(step.ch);
  const within = STEPS.filter(s => s.ch === step.ch);
  const at = within.findIndex(s => s.id === stepId);
  return {index, fill: (at + 1) / within.length};
}
