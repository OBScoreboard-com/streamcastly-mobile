import {StyleSheet} from 'react-native';

// Layout only — colours come from the theme at render time.
export default StyleSheet.create({
  header: {gap: 14, marginBottom: 12},
  listContent: {paddingBottom: 28, gap: 12},
  column: {gap: 12},
  intro: {fontSize: 13, lineHeight: 19},

  // Upload zone
  uploadCard: {alignItems: 'center', gap: 8, paddingVertical: 18},
  uploadIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  uploadTitle: {fontSize: 16, fontWeight: '800'},
  uploadSub: {fontSize: 12},
  uploadAsLabel: {fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 8, marginBottom: 2},
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
    height: 48,
    borderRadius: 12,
    marginTop: 10,
  },
  uploadBtnText: {fontSize: 15, fontWeight: '800'},

  // Stats
  statsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  statPill: {
    flexGrow: 1,
    minWidth: '46%',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  statLabel: {fontSize: 13, fontWeight: '700'},
  statSub: {fontSize: 11, marginTop: 2},

  // Filter
  tabsRow: {marginTop: 2},

  // Grid
  loading: {paddingVertical: 40, alignItems: 'center'},
  tile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  tileSpacer: {flex: 1},
  badge: {
    position: 'absolute',
    top: 8,
    left: 8,
    zIndex: 2,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {fontSize: 10, fontWeight: '700'},
  thumbWrap: {height: 120, alignItems: 'center', justifyContent: 'center'},
  thumb: {width: '82%', height: '78%'},
  tileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 8,
  },
  tileMeta: {flex: 1},
  tileName: {fontSize: 13, fontWeight: '700'},
  tileSize: {fontSize: 11, marginTop: 1},
  deleteBtn: {padding: 6},
});
