import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  scroll: {paddingBottom: 44, paddingTop: 4, paddingHorizontal: 16, gap: 14},
  email: {fontSize: 15, fontWeight: '600'},
  subtle: {fontSize: 12, marginTop: 4},
  signOut: {marginTop: 2},

  profileCard: {flexDirection: 'row', alignItems: 'center', gap: 14},
  profileAvatar: {width: 52, height: 52, borderRadius: 26},
  profileAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  profileInitial: {fontSize: 22, fontWeight: '800'},
  profileInfo: {flex: 1},
  profileName: {fontSize: 17, fontWeight: '800', letterSpacing: -0.3},
  profileEmail: {fontSize: 13, marginTop: 3},

  prefsSpinner: {marginVertical: 12},
  keyInfo: {flex: 1},
  keyGlyph: {width: 26, alignItems: 'center', justifyContent: 'center'},
  keyRow: {flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8},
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
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: {width: 0, height: 12},
    elevation: 16,
  },
  modalTitle: {fontSize: 15, fontWeight: '700', marginBottom: 12},
  modalInput: {marginBottom: 14},
  modalActions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8},
});
