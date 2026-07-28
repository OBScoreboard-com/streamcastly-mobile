import {StyleSheet} from 'react-native';
import {type} from '../../theme/typography';

// Layout-only styles for TemplatesScreen — colours come from the theme at
// render time (see LoginScreen.styles.js for the convention). Sizes and
// weights come from the type scale; nothing here invents a 13.5 or a 9.5.
export default StyleSheet.create({
  // Quick-create bottom sheet
  sheetFill: {flex: 1},
  sheetVeil: {...StyleSheet.absoluteFillObject},
  sheetKav: {flex: 1, justifyContent: 'flex-end'},
  sheetPanel: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 20,
  },
  sheetGrabber: {width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14},
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: type.heading,
  sheetClose: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCta: {marginTop: 20},
  sheetGhost: {marginTop: 6},

  loadingWrap: {flex: 1, justifyContent: 'center'},
  list: {paddingHorizontal: 20, paddingTop: 4, paddingBottom: 48},

  // Status filter row (All / Live / Drafts / Previous)
  tabsWrap: {paddingHorizontal: 20, paddingBottom: 12},
  tabs: {gap: 8},
  emptyFilterWrap: {paddingTop: 40, alignItems: 'center', paddingHorizontal: 24},
  emptyFilterText: {...type.body, textAlign: 'center'},

  // ---- Lead card ---------------------------------------------------------
  // No shadow here: depth is Card's `level`, so the one lifted thing on the
  // page stays the one lifted thing.
  card: {borderRadius: 14, borderWidth: 1, overflow: 'hidden'},

  // Preview band — the real scoreboard on a broadcast-style stage.
  // 16:9 broadcast stage (height set inline from the card width).
  previewBand: {
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#0b0e16',
  },
  previewBgImage: {resizeMode: 'cover'},
  previewFallback: {alignItems: 'center', gap: 8, paddingVertical: 12},
  previewFallbackText: type.caption,
  statusBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    // The capsule is reserved for status. It is the one place in the app where
    // "pill" carries meaning, so it is the one place that still uses 999.
    borderRadius: 999,
  },
  statusText: {...type.status, textTransform: 'uppercase'},
  liveDot: {width: 6, height: 6, borderRadius: 3},
  platBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  cardBody: {paddingHorizontal: 16, paddingTop: 13, paddingBottom: 14, gap: 10},

  // Title + overflow menu
  titleRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  titleWrap: {flex: 1},
  cardName: {...type.heading, fontSize: 23, lineHeight: 26},
  cardDesc: {...type.sub, marginTop: 1},
  menuBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Matchup — one divider above it, and that is the only rule on the card.
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 13,
    gap: 10,
  },
  teamSide: {flex: 1, alignItems: 'center', gap: 7},
  teamCrest: {width: 34, height: 34, borderRadius: 10, borderWidth: 1},
  teamCrestMono: {alignItems: 'center', justifyContent: 'center'},
  teamInitial: {...type.subheading, fontSize: 15, lineHeight: 18},
  teamName: {...type.subStrong, textAlign: 'center'},
  vsText: type.status,

  metaLine: type.caption,

  // ---- Compact rows ------------------------------------------------------
  rows: {marginTop: 10, gap: 8},
  row: {borderRadius: 12},
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  rowCrests: {flexDirection: 'row', alignItems: 'center'},
  rowCrest: {width: 30, height: 30, borderRadius: 9, borderWidth: 2},
  rowCrestBack: {marginLeft: -11},
  rowCrestInitial: {...type.caption, fontWeight: '700'},
  rowText: {flex: 1, gap: 2},
  rowName: type.bodyStrong,
  rowMeta: type.caption,
  rowDot: {width: 7, height: 7, borderRadius: 3.5},

  // ⋯ menu sheet rows (panel/grabber/title reuse the quick-create sheet styles)
  menuRows: {gap: 8},
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowText: {flex: 1},
  menuLabel: type.bodyStrong,
  menuSub: {...type.caption, marginTop: 1},

  quickBtn: {marginTop: 4, width: '100%'},

  emptyActions: {marginTop: 8, gap: 12, alignItems: 'stretch', alignSelf: 'stretch', paddingHorizontal: 8},
});
