import {StyleSheet} from 'react-native';

// Layout only — no colours. Theme palette is applied at render via the UI
// primitives (Screen, TextField, Chip, etc.) and a handful of inline tokens.
export default StyleSheet.create({
  root: {flexDirection: 'row'},
  scroll: {flex: 1},
  scrollContent: {padding: 20, paddingBottom: 40},

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  backBtn: {width: 80},
  backText: {fontSize: 14, fontWeight: '600'},
  title: {fontSize: 18, fontWeight: '700', flex: 1, textAlign: 'center'},

  row: {flexDirection: 'row', gap: 12},
  halfCol: {flex: 1},
  field: {marginTop: 8},

  skinPreview: {marginBottom: 10, marginTop: 8},

  // Right-side sidebar that hosts GO LIVE — unique to this screen, so its
  // styles live here rather than in a UI primitive.
  footer: {
    justifyContent: 'center',
    padding: 16,
    borderLeftWidth: 1,
  },
  goLiveBtn: {
    borderRadius: 10,
    paddingHorizontal: 32,
    paddingVertical: 16,
    alignItems: 'center',
  },
  goLiveBtnDisabled: {opacity: 0.5},
  goLiveText: {color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 2},
});
