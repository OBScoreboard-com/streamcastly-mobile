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

  // Status badge on a card
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginRight: 8,
  },
  statusText: {fontSize: 10, fontWeight: '800', letterSpacing: 0.5},

  card: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: {width: 0, height: 8},
    elevation: 5,
  },
  rail: {position: 'absolute', left: 0, top: 0, bottom: 0, width: 4},
  cardBody: {paddingVertical: 16, paddingLeft: 20, paddingRight: 14},

  cardHeader: {flexDirection: 'row', alignItems: 'center', marginBottom: 12},
  cardName: {fontSize: 16.5, fontWeight: '800', letterSpacing: -0.3, flex: 1},
  headerGlyph: {marginRight: 10},
  playPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },

  teamsRow: {flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8},
  logoThumb: {width: 22, height: 22, borderRadius: 6},
  cardMeta: {fontSize: 13.5, fontWeight: '600', flexShrink: 1},
  vs: {fontSize: 11, fontWeight: '700', letterSpacing: 0.5, marginHorizontal: 2},

  metaRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  pillText: {fontSize: 11, fontWeight: '600', letterSpacing: 0.2},

  cardActions: {flexDirection: 'row', borderTopWidth: 1},
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  deleteBtn: {borderLeftWidth: 1},
  actionText: {fontSize: 13, fontWeight: '700'},

  quickBtn: {marginTop: 4, width: '100%'},

  emptyActions: {marginTop: 8, gap: 12, alignItems: 'stretch', alignSelf: 'stretch', paddingHorizontal: 8},
});
