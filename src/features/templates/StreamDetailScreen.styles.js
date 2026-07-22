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
  preview: {
    height: 150,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#0b0e16', // dark stage so overlays read like on camera
  },
  previewBg: {flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center'},
  previewBgImage: {resizeMode: 'cover'},
  previewEmpty: {fontSize: 13, fontWeight: '600'},

  card: {gap: 14},
  field: {gap: 6},

  slotRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  slotCrest: {width: 44, height: 44, borderRadius: 12, borderWidth: 1, resizeMode: 'cover'},
  slotCrestEmpty: {alignItems: 'center', justifyContent: 'center'},
  slotInitial: {fontSize: 17, fontWeight: '800'},
  slotField: {flex: 1},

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
});
