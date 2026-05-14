import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  content: {padding: 20, paddingBottom: 40, gap: 14},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerBtn: {fontSize: 14},
  headerSave: {fontSize: 14, fontWeight: '800', letterSpacing: 1},
  title: {fontSize: 17, fontWeight: '700'},
  row: {flexDirection: 'row', gap: 12},
  col: {flex: 1},
  preview: {marginBottom: 10},

  // Logo control
  logoRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  logoPreview: {
    width: 56,
    height: 56,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  logoImage: {width: '100%', height: '100%', resizeMode: 'contain'},
  logoPlaceholder: {fontSize: 10},
  logoActions: {flex: 1, gap: 6},

  // Colour swatches
  swatchRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  swatch: {width: 28, height: 28, borderRadius: 14, borderWidth: 2},
  swatchEmpty: {justifyContent: 'center', alignItems: 'center'},
  swatchSlash: {fontSize: 14},
});
