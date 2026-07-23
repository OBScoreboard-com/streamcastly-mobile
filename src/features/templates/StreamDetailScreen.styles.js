import {StyleSheet} from 'react-native';

// Layout only — colours from the theme at render time.
export default StyleSheet.create({
  scroll: {paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40, gap: 16},
  loadingWrap: {flex: 1, justifyContent: 'center'},

  // Sport badge — rides on the preview stage, top-left.
  sportBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  sportBadgeText: {fontSize: 11, fontWeight: '800', letterSpacing: 0.5},
  previewBadge: {position: 'absolute', top: 8, left: 8, zIndex: 2},

  // Preview
  // 16:9 broadcast stage (height set inline from the measured width).
  preview: {
    borderRadius: 16,
    overflow: 'hidden',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#0b0e16', // dark stage so overlays read like on camera
  },
  previewBgImage: {resizeMode: 'cover'},
  previewEmptyWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewEmpty: {
    fontSize: 13,
    fontWeight: '700',
    color: '#E6EDF5',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
  },
  // Source chip (CAMERA / PREVIEW) — fixed light-on-dark, it rides on video.
  previewSourceBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 2,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  previewSourceLive: {backgroundColor: 'rgba(28,126,214,0.75)'},
  previewSourceText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },

  card: {gap: 14},
  field: {gap: 6},

  // Team branding columns (name / library pick / logo / colour / flag)
  teamRow: {flexDirection: 'row', gap: 14},
  teamCol: {flex: 1, gap: 8},
  chooseTeamBtn: {alignSelf: 'flex-start'},
  assetRow: {gap: 8},
  assetPreview: {
    height: 54,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  assetImage: {width: '100%', height: '100%', resizeMode: 'contain'},
  assetPlaceholder: {fontSize: 11.5, fontWeight: '600'},
  assetActions: {gap: 8},

  rallyNote: {fontSize: 13, lineHeight: 19},

  footer: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerBtn: {flex: 1},
  footerBtnInner: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8},
  footerBtnText: {fontSize: 17, fontWeight: '800', letterSpacing: 0.3},
});