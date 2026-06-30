import {StyleSheet} from 'react-native';

// Layout only — colours come from the theme at render time.
export default StyleSheet.create({
  // Composited preview of the editable stack (what TAKE will push).
  previewWrap: {marginBottom: 12, gap: 6},
  previewLabel: {fontSize: 11, fontWeight: '800', letterSpacing: 1},
  previewStage: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0b0e16',
    borderRadius: 10,
    paddingVertical: 8,
    overflow: 'hidden',
  },

  // Program / Preview status strip (staged mode).
  pgmBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  pgmBadges: {flexDirection: 'row', alignItems: 'center', gap: 8},
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  pgmActions: {flexDirection: 'row', alignItems: 'center', gap: 8},
  takeBtn: {minWidth: 96},

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerTitle: {fontSize: 13, fontWeight: '800', letterSpacing: 1},

  // Layer list
  list: {gap: 8},
  layerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  grip: {opacity: 0.5},
  layerName: {flex: 1, fontSize: 14, fontWeight: '600'},
  layerNameOff: {opacity: 0.45},
  layerCat: {fontSize: 11, fontWeight: '600', marginTop: 1},
  flex1: {flex: 1},
  layerBtns: {flexDirection: 'row', alignItems: 'center', gap: 2},
  iconBtn: {padding: 6, borderRadius: 8},
  iconBtnDisabled: {opacity: 0.25},

  emptyWrap: {paddingVertical: 24, alignItems: 'center'},
  emptyText: {fontSize: 13, textAlign: 'center'},

  // Inspector
  inspector: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  inspectorTitle: {fontSize: 15, fontWeight: '800'},
  field: {gap: 6},
  multiline: {minHeight: 72, textAlignVertical: 'top'},
  imageField: {flexDirection: 'row', alignItems: 'center', gap: 12},
  imageThumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  imageThumbImg: {width: '100%', height: '100%'},
  imageSampleTag: {fontSize: 10, fontWeight: '700'},
  imageActions: {flex: 1, gap: 6},
  anchorGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  anchorChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  anchorText: {fontSize: 12, fontWeight: '600'},
  // Read-only position line for fixed-placement overlays.
  fixedPosNote: {fontSize: 13, fontWeight: '700'},
  noEditNote: {fontSize: 12, fontStyle: 'italic'},
});
