import {StyleSheet} from 'react-native';
import {type} from '../../../theme/typography';

// Layout only — every colour is applied at render from the palette, because
// this screen (unlike the viewfinder) is themed.
//
// The card's HEIGHT is set inline from the window (see SHARE_OF_SCREEN): it is
// meant to be about a third of what you see, and a fixed number that is a third
// of a Pro Max is half of an SE.
export default StyleSheet.create({
  root: {gap: 10, paddingBottom: 16},

  card: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 14,
    gap: 12,
  },

  // ── Head ────────────────────────────────────────────────────────────────
  // Two micro-kickers: what the card is, and the window it covers. The design's
  // uppercase, wide-tracked label — the one preset in this app allowed to carry
  // tracking (CLAUDE.md → Typography).
  head: {flexDirection: 'row', alignItems: 'center'},
  headTitle: {...type.status, textTransform: 'uppercase', flex: 1},
  headRange: {...type.status, textTransform: 'uppercase'},

  // ── The number ──────────────────────────────────────────────────────────
  // The design makes this the card: very large, very tight, and tabular so the
  // digits do not shift when history reloads underneath it.
  hero: {
    ...type.heading,
    fontSize: 52,
    lineHeight: 54,
    letterSpacing: -2.2,
    fontVariant: ['tabular-nums'],
    marginTop: 14,
  },
  heroKick: {...type.status, textTransform: 'uppercase', marginTop: 2},

  // ── Chart ───────────────────────────────────────────────────────────────
  // Takes the card's remaining height, so the card's own height is the only
  // number that decides how tall the bars are.
  chart: {flex: 1, justifyContent: 'flex-end', marginTop: 14},
  chartEmpty: {flex: 1, justifyContent: 'center'},
  emptyText: {...type.caption, lineHeight: 17},

  bars: {flexDirection: 'row', alignItems: 'flex-end', gap: 5, flex: 1},
  barCol: {flex: 1, gap: 6},
  // The column the bar grows inside. Bars are a PERCENTAGE of this, so nothing
  // has to be measured before the chart can draw.
  barTrack: {flex: 1, justifyContent: 'flex-end'},
  bar: {borderRadius: 4, minHeight: 3},
  barTick: {...type.caption, fontSize: 9.5, lineHeight: 11, textAlign: 'center'},

  // ── Foot ────────────────────────────────────────────────────────────────
  foot: {flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14},
  footDelta: {...type.subStrong, flex: 1},
  footOpen: {flexDirection: 'row', alignItems: 'center', gap: 3},
  footOpenText: {...type.status, textTransform: 'uppercase'},

  // ── Shortcut pills ──────────────────────────────────────────────────────
  // Content-sized, not stretched: these are shortcuts, and a full-width button
  // would read as this tab's primary action, which is creating a stream.
  pills: {flexDirection: 'row', gap: 8},
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  pillLabel: type.subStrong,
});
