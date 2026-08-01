import {StyleSheet} from 'react-native';
import {type} from '../../theme/typography';

// Layout only — colours from the theme at render time.
export default StyleSheet.create({
  root: {gap: 14},
  preview: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  previewBgImage: {opacity: 0.9},
  previewEmptyWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewEmpty: {...type.sub},
  editorCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
});
