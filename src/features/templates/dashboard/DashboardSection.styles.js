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
    paddingBottom: 12,
  },

  // ── Head ────────────────────────────────────────────────────────────────
  // Two micro-kickers: what the card is, and the window it covers. The design's
  // uppercase, wide-tracked label — the one preset in this app allowed to carry
  // tracking (CLAUDE.md → Typography). Lives outside the pager so it does not
  // swipe away with the figure.
  head: {flexDirection: 'row', alignItems: 'center', marginBottom: 4},
  headTitle: {...type.status, textTransform: 'uppercase', flex: 1},
  headRange: {...type.status, textTransform: 'uppercase'},

  // The remaining card height, after the header and the page dots. Pages are
  // sized to this width (measured, not the window) so pagingEnabled snaps
  // exactly one figure at a time. The ScrollView itself has to fill the slot
  // and stretch its children: a horizontal pager with auto-height pages
  // collapses the chart, which is the one thing that takes leftover space.
  pagerSlot: {flex: 1, overflow: 'hidden'},
  pager: {flex: 1},

  // ── The number ──────────────────────────────────────────────────────────
  // The design makes this the card: very large, very tight, and tabular so the
  // digits do not shift when history reloads underneath it.
  hero: {
    ...type.heading,
    fontSize: 52,
    lineHeight: 54,
    letterSpacing: -2.2,
    fontVariant: ['tabular-nums'],
    marginTop: 10,
  },
  heroKick: {...type.status, textTransform: 'uppercase', marginTop: 2},

  // ── Chart ───────────────────────────────────────────────────────────────
  // Takes the page's remaining height, so the card's own height is the only
  // number that decides how tall the bars are.
  chart: {flex: 1, justifyContent: 'flex-end', marginTop: 12},
  chartEmpty: {flex: 1, justifyContent: 'center'},
  emptyText: {...type.caption, lineHeight: 17},

  bars: {flexDirection: 'row', alignItems: 'flex-end', gap: 5, flex: 1},
  barCol: {flex: 1, gap: 6},
  // The column the bar grows inside. Bars are a PERCENTAGE of this, so nothing
  // has to be measured before the chart can draw.
  barTrack: {flex: 1, justifyContent: 'flex-end'},
  bar: {borderRadius: 4, minHeight: 3},
  barTick: {...type.caption, fontSize: 10, lineHeight: 12, textAlign: 'center'},

  // ── Foot ────────────────────────────────────────────────────────────────
  foot: {flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12},
  footDelta: {...type.subStrong, flex: 1},
  footOpen: {flexDirection: 'row', alignItems: 'center', gap: 3},
  footOpenText: {...type.status, textTransform: 'uppercase'},

  // ── Page dots ───────────────────────────────────────────────────────────
  // Sit on the card, not on each page, so they do not swipe away with the
  // figure they are labelling. Circles: 999 is the reserved radius for dots.
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
  },
  dot: {width: 6, height: 6, borderRadius: 999},

  // ── Shortcut buttons ────────────────────────────────────────────────────
  // Equal flex on one row: they are a pair of destinations, not chips, and a
  // label-sized Media next to a wider Teams made the row look unfinished.
  pills: {flexDirection: 'row', gap: 8},
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  pillLabel: type.subStrong,
});
