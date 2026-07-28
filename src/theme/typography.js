import {FONT_DISPLAY, FONT_FAMILY} from './fonts';

// The app's type scale. Two rules keep it honest:
//
//   1. Sizes come from this file. No more 13.5 / 12.5 / 9.5 one-offs nudged
//      until they looked right — those are the fingerprint of type that was
//      never designed.
//   2. Hierarchy comes from FACE and WEIGHT before it comes from size. The
//      condensed display face carries titles and numerals; Inter carries
//      everything you actually read. Body text is 400/500, not 700 — when
//      every line is bold, nothing is emphasised.
//
// Presets are plain objects so they can be spread into StyleSheet.create or
// dropped straight into a style array.

const display = {fontFamily: FONT_DISPLAY, fontWeight: '700'};
const ui = {fontFamily: FONT_FAMILY};

export const type = {
  // ---- Display face: titles, names, numerals -----------------------------
  // Condensed cuts want slightly negative tracking at large sizes and a
  // tighter leading than the body face.
  hero: {...display, fontSize: 34, lineHeight: 36, letterSpacing: -0.2},
  title: {...display, fontSize: 26, lineHeight: 29, letterSpacing: -0.1},
  heading: {...display, fontSize: 21, lineHeight: 24},
  subheading: {...display, fontSize: 17, lineHeight: 20},
  // Scores, durations, bitrates — anything read as a figure, not a word.
  numeric: {...display, fontSize: 20, lineHeight: 22},

  // ---- Body face: everything you read ------------------------------------
  body: {...ui, fontSize: 15, lineHeight: 21, fontWeight: '400'},
  bodyStrong: {...ui, fontSize: 15, lineHeight: 21, fontWeight: '600'},
  sub: {...ui, fontSize: 13, lineHeight: 18, fontWeight: '400'},
  subStrong: {...ui, fontSize: 13, lineHeight: 18, fontWeight: '600'},
  caption: {...ui, fontSize: 12, lineHeight: 16, fontWeight: '500'},

  // ---- Micro labels ------------------------------------------------------
  // Uppercase is reserved for status ("LIVE", "DRAFT"). Section labels are
  // sentence case now: tracked-out caps on every group heading was doing more
  // to date the UI than any single colour.
  label: {...ui, fontSize: 12, lineHeight: 15, fontWeight: '600', letterSpacing: 0.2},
  // Small caps text does need a little air — this is the one place tracking
  // above 0.2 is correct, not a tic.
  status: {
    ...ui,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },

  // ---- Controls ----------------------------------------------------------
  button: {...ui, fontSize: 15, fontWeight: '600', letterSpacing: 0.1},
  buttonSm: {...ui, fontSize: 13, fontWeight: '600', letterSpacing: 0.1},
  buttonLg: {...ui, fontSize: 16, fontWeight: '600', letterSpacing: 0.1},
};

export default type;
