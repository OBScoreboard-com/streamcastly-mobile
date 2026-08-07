import {StyleSheet} from 'react-native';

// Layout only — colours applied from the theme at render time.
export default StyleSheet.create({
  backdrop: {flex: 1, justifyContent: 'flex-end'},
  // Centred form-sheet: full-width on portrait phones, capped at 640 in
  // landscape so the sheet doesn't span the whole screen over the live feed.
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    maxHeight: '90%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  title: {fontSize: 18, fontWeight: '700'},
  closeBtn: {padding: 6},
  doneText: {fontSize: 15, fontWeight: '700'},
  spacer: {flex: 1},

  controls: {paddingHorizontal: 16, gap: 10, marginBottom: 8},
  tabs: {paddingRight: 16},

  // flex:1 gives the windowed FlatList a bounded height inside the sheet so it
  // only renders the visible tiles (their SVG art is expensive).
  list: {flexGrow: 1, flexShrink: 1},
  gridContent: {paddingHorizontal: 16, paddingBottom: 28, gap: 12},
  row: {flexDirection: 'row', gap: 12},

  // Category section headers on the All tab. The grid's own `gap` provides the
  // bottom spacing; the top margin separates a section from the tiles above.
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionCount: {fontSize: 12, fontWeight: '600'},

  tile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  preview: {
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  previewLabel: {fontSize: 12, fontWeight: '700', textAlign: 'center'},
  previewSub: {fontSize: 10, marginTop: 3, textAlign: 'center'},
  tileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tileName: {flex: 1, fontSize: 13, fontWeight: '700', lineHeight: 16},
  addPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  addText: {fontSize: 12, fontWeight: '700'},

  empty: {paddingVertical: 40, alignItems: 'center'},
  emptyText: {fontSize: 13},

  // Matches a real tile's box (96 preview + ~36 footer) so the skeleton→grid
  // swap doesn't shift layout.
  skeletonTile: {flex: 1, height: 132, borderRadius: 14},
});
