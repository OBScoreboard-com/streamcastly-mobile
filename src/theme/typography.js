import {uiFont} from './fonts';

// The app's type scale. Two rules keep it honest:
//
//   1. Sizes come from this file. No more 13.5 / 12.5 / 9.5 one-offs nudged
//      until they looked right — those are the fingerprint of type that was
//      never designed.
//   2. Hierarchy comes from FACE and WEIGHT before it comes from size. The
//      display face carries titles and numerals at 800; the same family at
//      400/500 carries everything you actually read. Body text is not 700 —
//      when every line is bold, nothing is emphasised.
//
// Presets are plain objects so they can be spread into StyleSheet.create or
// dropped straight into a style array.

// 800, not 700. The display face is the same family as the body face now, so
// weight is the only tier separator left and it has to be a real step: 700 sits
// close enough to the body's 600 that a heading stopped reading as a heading.
// FAMILY COMES FROM THE WEIGHT, not from a constant. Pretendard's static cuts
// are separate families on iOS, so `uiFont` is the only correct way to name a
// face — see the note at the top of ./fonts.js. Every preset below therefore
// builds its family from the weight it wants rather than spreading one string.
const display = uiFont('800');
const w = weight => uiFont(weight);

export const type = {
  // ---- Display face: titles, names, numerals -----------------------------
  // The negative tracking here was for a CONDENSED face, which needs tightening
  // at large sizes to stop the counters opening up. League Spartan is geometric
  // and already wide, so the same values crowd it — hero/title sit at 0 now.
  // Leading gets a point back for the same reason.
  hero: {...display, fontSize: 34, lineHeight: 38},
  title: {...display, fontSize: 26, lineHeight: 30},
  heading: {...display, fontSize: 21, lineHeight: 25},
  subheading: {...display, fontSize: 17, lineHeight: 21},
  // Scores, durations, bitrates — anything read as a figure, not a word.
  numeric: {...display, fontSize: 20, lineHeight: 22},

  // ---- Body face: everything you read ------------------------------------
  body: {...w('400'), fontSize: 15, lineHeight: 21},
  bodyStrong: {...w('600'), fontSize: 15, lineHeight: 21},
  sub: {...w('400'), fontSize: 13, lineHeight: 18},
  subStrong: {...w('600'), fontSize: 13, lineHeight: 18},
  caption: {...w('500'), fontSize: 12, lineHeight: 16},

  // ---- Micro labels ------------------------------------------------------
  // Uppercase is reserved for status ("LIVE", "DRAFT"). Section labels are
  // sentence case now: tracked-out caps on every group heading was doing more
  // to date the UI than any single colour.
  label: {...w('600'), fontSize: 12, lineHeight: 15, letterSpacing: 0.2},
  // Small caps text does need a little air — this is the one place tracking
  // above 0.2 is correct, not a tic.
  status: {
    ...w('700'),
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.5,
  },

  // ---- Controls ----------------------------------------------------------
  button: {...w('600'), fontSize: 15, letterSpacing: 0.1},
  buttonSm: {...w('600'), fontSize: 13, letterSpacing: 0.1},
  buttonLg: {...w('600'), fontSize: 16, letterSpacing: 0.1},
};

export default type;
