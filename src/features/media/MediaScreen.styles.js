import {StyleSheet} from 'react-native';

// Layout only — colours come from the theme at render time.
export default StyleSheet.create({
  header: {gap: 12, marginBottom: 14},
  listContent: {paddingBottom: 28, gap: 12},
  column: {gap: 12},

  // Quiet "8 items · 3.1 MB" line under the filter chips.
  metaLine: {fontSize: 12, marginTop: -2},

  // Grid
  loading: {paddingVertical: 40, alignItems: 'center'},
  tile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  tileSpacer: {flex: 1},
  thumbWrap: {height: 116, alignItems: 'center', justifyContent: 'center'},
  thumb: {width: '82%', height: '78%'},
  // Category tag sits on the artwork, bottom-left (only shown on the "All"
  // tab — inside a filtered tab it would repeat on every tile).
  badge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  badgeText: {fontSize: 9.5, fontWeight: '700', letterSpacing: 0.3},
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
  deleteBtn: {padding: 4},
});
