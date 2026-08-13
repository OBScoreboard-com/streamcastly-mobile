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

  // Status filter (All / Live / Drafts / Previous). A header dropdown plus a
  // sheet, not a chip row: the row spent a permanent band of vertical space on
  // a control that is set once and rarely touched.
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    // The trigger states the ACTIVE filter and nothing else — no count. It
    // shares the header with the title, and every point it takes comes off the
    // subtitle; the counts live in the sheet, where there is room for them.
    maxWidth: 128,
  },
  filterBtnLabel: {...type.subStrong, flexShrink: 1},
  // Sheet rows. Taller than the ⋯ menu's rows because they carry one line, not
  // two, and a 44pt target is the floor.
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  filterRowLabel: {...type.bodyStrong, flex: 1},
  filterRowCount: type.caption,
  emptyFilterWrap: {paddingTop: 40, alignItems: 'center', paddingHorizontal: 24},
  emptyFilterText: {...type.body, textAlign: 'center'},

  // ---- Stream card -------------------------------------------------------
  // No shadow here: depth is Card's `level` — the lead card takes level 2 and
  // every card behind it level 1, so the one lifted thing stays the one lifted
  // thing even though the whole list is now open.
  // marginBottom rather than a gap on the list: each card is wrapped in its own
  // <Reveal>, so the spacing has to belong to the card itself.
  card: {borderRadius: 14, borderWidth: 1, overflow: 'hidden', marginBottom: 12},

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

  // (The compact-row styles went with StreamRow — every stream now renders as
  // a full card. See the note in TemplatesScreen.js.)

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
