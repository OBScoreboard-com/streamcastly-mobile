import {StyleSheet} from 'react-native';

// Layout-only styles for TemplatesScreen — colours come from the theme at
// render time (see LoginScreen.styles.js for the convention).
export default StyleSheet.create({
  // Quick-create bottom sheet
  sheetFill: {flex: 1},
  sheetVeil: {...StyleSheet.absoluteFillObject},
  sheetKav: {flex: 1, justifyContent: 'flex-end'},
  sheetPanel: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 20,
  },
  sheetGrabber: {width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14},
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: {fontSize: 18, fontWeight: '800', letterSpacing: -0.3},
  sheetClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCta: {marginTop: 20},
  sheetGhost: {marginTop: 6},

  loadingWrap: {flex: 1, justifyContent: 'center'},
  list: {paddingHorizontal: 20, paddingTop: 4, paddingBottom: 48, gap: 14},

  // Status filter row (All / Live / Drafts / Previous)
  tabsWrap: {paddingHorizontal: 20, paddingBottom: 10},
  tabs: {gap: 8},
  emptyFilterWrap: {paddingTop: 40, alignItems: 'center', paddingHorizontal: 24},
  emptyFilterText: {fontSize: 14, textAlign: 'center'},

  card: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: {width: 0, height: 8},
    elevation: 5,
  },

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
  previewFallbackText: {fontSize: 12.5, fontWeight: '600'},
  statusBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {fontSize: 9.5, fontWeight: '800', letterSpacing: 0.7},
  liveDot: {width: 6, height: 6, borderRadius: 3},
  platBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  cardBody: {paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, gap: 10},

  // Title + overflow menu
  titleRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  titleWrap: {flex: 1},
  cardName: {fontSize: 18, fontWeight: '800', letterSpacing: -0.4},
  cardDesc: {fontSize: 13, marginTop: 2},
  menuBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Matchup — divider above, no box, tight spacing
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 10,
  },
  teamSide: {flex: 1, alignItems: 'center', gap: 6},
  teamCrest: {width: 34, height: 34, borderRadius: 11, borderWidth: 1},
  teamCrestMono: {alignItems: 'center', justifyContent: 'center'},
  teamInitial: {fontSize: 14, fontWeight: '800'},
  teamName: {fontSize: 13.5, fontWeight: '700', textAlign: 'center'},
  vsText: {fontSize: 11, fontWeight: '800', letterSpacing: 0.8},

  metaRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: {fontSize: 11, fontWeight: '600', letterSpacing: 0.2},

  // Timestamps
  timeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 2,
  },
  timeItem: {flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1},
  timeText: {fontSize: 11.5, fontWeight: '600'},

  // ⋯ menu sheet rows (panel/grabber/title reuse the quick-create sheet styles)
  menuRows: {gap: 10},
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowText: {flex: 1},
  menuLabel: {fontSize: 15, fontWeight: '700'},
  menuSub: {fontSize: 12, marginTop: 2},

  quickBtn: {marginTop: 4, width: '100%'},

  emptyActions: {marginTop: 8, gap: 12, alignItems: 'stretch', alignSelf: 'stretch', paddingHorizontal: 8},
});
