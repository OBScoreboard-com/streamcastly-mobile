import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  scroll: {paddingBottom: 40, paddingHorizontal: 16, gap: 12},
  email: {fontSize: 15, fontWeight: '600'},
  subtle: {fontSize: 12, marginTop: 4},
  signOut: {marginTop: 16},

  keyRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8},
  keyPlatform: {fontSize: 14, fontWeight: '700'},
  keyValue: {fontSize: 12, marginTop: 2},
  keyActions: {flexDirection: 'row', gap: 8},

  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  aboutKey: {fontSize: 13},
  aboutValue: {fontSize: 13, fontWeight: '600'},

  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    borderRadius: 12,
    borderWidth: 1,
    padding: 18,
  },
  modalTitle: {fontSize: 15, fontWeight: '700', marginBottom: 12},
  modalInput: {marginBottom: 14},
  modalActions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8},
});
