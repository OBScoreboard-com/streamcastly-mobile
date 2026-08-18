import {StyleSheet} from 'react-native';
import {type} from '../../theme/typography';

// Layout only — colours are applied at render from the palette.
//
// ── WHERE THIS DESIGN COMES FROM ────────────────────────────────────────────
// The structure and typography follow the "SIGNAL" design handoff: an uppercase
// micro-kicker over a very large tabular number, a segmented range control, bar
// strips whose PEAK is the accent one, and per-platform rows carrying a colour
// dot, a share bar and a row of mini stats.
//
// What is NOT carried over is the prototype's fixed dark palette. That mock is
// dark-only frosted glass; this app is themed, and these screens currently
// render light. A hardcoded dark card on a light screen is not the design, it
// is a hole in one. So the shapes, rhythm and type scale are the design's and
// the colours are the app's — which is also what keeps it correct when the
// theme flips.
export default StyleSheet.create({
  loadingWrap: {flex: 1, justifyContent: 'center'},
  content: {paddingHorizontal: 18, paddingTop: 4, gap: 14},

  // ── Segmented range control ─────────────────────────────────────────────
  // A pill of pills. Equal flex so the three sit on a grid rather than sizing
  // to their labels, which would make "90D" the widest and read as selected.
  segw: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  segBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segLabel: {...type.status, letterSpacing: 1},

  // ── Hero ────────────────────────────────────────────────────────────────
  card: {borderRadius: 20, borderWidth: 1, padding: 20},
  kick: {...type.status, textTransform: 'uppercase'},
  // The design's defining element: very large, tight, and tabular so the digits
  // do not jitter as the range changes.
  heroRow: {flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 14, marginBottom: 8},
  heroNum: {
    ...type.heading,
    fontSize: 54,
    lineHeight: 54,
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  heroDelta: {...type.subStrong, paddingBottom: 8},

  // ── Bar strip ───────────────────────────────────────────────────────────
  bars: {flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 56, marginTop: 20},
  barCol: {flex: 1, justifyContent: 'flex-end'},
  bar: {borderRadius: 4, minHeight: 3},
  barAxis: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 10},

  // ── Section heads ───────────────────────────────────────────────────────
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    paddingTop: 10,
  },

  // ── Platform rows ───────────────────────────────────────────────────────
  rows: {gap: 10},
  row: {borderRadius: 16, borderWidth: 1, padding: 16},
  rowHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  rowName: {flexDirection: 'row', alignItems: 'center', gap: 9},
  dot: {width: 9, height: 9, borderRadius: 3},
  rowTitle: {...type.subStrong, textTransform: 'capitalize'},
  rowCount: {...type.heading, fontSize: 20, lineHeight: 22, fontVariant: ['tabular-nums']},
  track: {height: 8, borderRadius: 999, overflow: 'hidden'},
  fill: {height: 8, borderRadius: 999},
  // Three mini stats, evenly split — the design's grid under each platform.
  mini: {flexDirection: 'row', gap: 10, marginTop: 14},
  miniCell: {flex: 1},
  miniLabel: {...type.status, textTransform: 'uppercase'},
  miniValue: {...type.subStrong, marginTop: 5, fontVariant: ['tabular-nums']},

  // ── Log ─────────────────────────────────────────────────────────────────
  logRow: {borderRadius: 16, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 14},
  logTop: {flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12},
  logTitle: {...type.subStrong, flex: 1},
  logValue: {...type.subStrong, fontVariant: ['tabular-nums']},
  logMeta: {...type.status, textTransform: 'uppercase', marginTop: 7},
});
