import {StyleSheet} from 'react-native';

// Layout only — colours come from the theme at render time (the swatch fills
// are the overlay's own colours, which are data, not chrome).
export default StyleSheet.create({
  root: {marginBottom: 12, gap: 8},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  group: {gap: 6},
  groupLabel: {fontSize: 11, fontWeight: '600', letterSpacing: 0.2},
  slots: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  slot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    minWidth: 108,
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchNone: {fontSize: 13, fontWeight: '600'},
  slotLabel: {flexShrink: 1, fontSize: 12, fontWeight: '500'},
});
