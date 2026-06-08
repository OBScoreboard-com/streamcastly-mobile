import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  content: {padding: 20, paddingBottom: 40, gap: 14},
  // Sticky header: lives outside the ScrollView so it stays pinned. Carries
  // its own horizontal padding (Screen is no longer `padded`) so it lines up
  // with the form content's 20px inset, plus a hairline separator.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  // Equal-width side slots keep the title optically centred regardless of the
  // Cancel/Save button widths.
  headerSide: {minWidth: 84, justifyContent: 'center'},
  headerSideRight: {alignItems: 'flex-end'},
  title: {flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700'},
  row: {flexDirection: 'row', gap: 12},
  col: {flex: 1},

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
