import {StyleSheet} from 'react-native';
import {type} from '../../../theme/typography';

// Layout only — every colour is passed in, because this tile is drawn on two
// very different surfaces (see OverlayTile.js).
export default StyleSheet.create({
  tile: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  tileIdle: {borderWidth: 1},
  tileAdded: {borderWidth: 1.5},
  preview: {
    height: 108,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  previewThumb: {width: '100%', height: '100%'},
  previewLabel: {...type.subStrong, textAlign: 'center'},
  previewSub: {...type.status, marginTop: 4, textAlign: 'center'},
  check: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Name sits under the art with no divider and no CTA — the whole card is
  // the control, so a footer pill was competing with the preview for space.
  meta: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
  },
  tileName: type.subStrong,
});
