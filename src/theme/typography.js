import {FONT_DISPLAY, FONT_FAMILY} from './fonts';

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
const display = {fontFamily: FONT_DISPLAY, fontWeight: '800'};
const ui = {fontFamily: FONT_FAMILY};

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
