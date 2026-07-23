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

  // Version line — small, centred, no chrome (standard app-settings footer).
  versionFooter: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 24,
    marginBottom: 8,
  },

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

  // Danger zone + delete-account sheet
  dangerCard: {borderWidth: 1.5, marginTop: 14, gap: 4},
  deleteBtn: {marginTop: 12, alignSelf: 'flex-start'},

  sheetFill: {flex: 1},
  sheetKav: {flex: 1, justifyContent: 'flex-end'},
  sheetPanel: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 20,
  },
  sheetGrabber: {width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16},
  deleteIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  deleteTitle: {fontSize: 20, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center'},
  deleteBody: {fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 8},
  deleteList: {gap: 8, marginTop: 14, marginBottom: 14, alignSelf: 'stretch'},
  deleteListRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  deleteBullet: {width: 5, height: 5, borderRadius: 3},
  deleteListText: {fontSize: 13.5, fontWeight: '600'},
  deleteWarn: {fontSize: 12.5, lineHeight: 18, marginBottom: 16},
  deleteConfirmBtn: {marginTop: 16},
  deleteCancelBtn: {marginTop: 6},
});