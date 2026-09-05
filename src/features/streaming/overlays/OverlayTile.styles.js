import {StyleSheet} from 'react-native';

// Layout only — every colour is passed in, because this tile is drawn on two
// very different surfaces (see OverlayTile.js).
export default StyleSheet.create({
  tile: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  tileIdle: {borderWidth: 1},
  tileAdded: {borderWidth: 1.5},
  preview: {
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  previewThumb: {width: '100%', height: '100%'},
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
});
