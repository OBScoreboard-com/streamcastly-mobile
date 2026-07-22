import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  loadingWrap: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  scroll: {flex: 1},
  content: {padding: 16, paddingTop: 14, paddingBottom: 24, gap: 14},
  // Sticky bottom save bar.
  footer: {paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1},
  cardGroup: {gap: 18},
  row: {flexDirection: 'row', gap: 12},
  col: {flex: 1},
  pickTeamBtn: {marginTop: 8, alignSelf: 'flex-start'},

  // Logo control
  logoRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  logoPreview: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  logoImage: {width: '100%', height: '100%', resizeMode: 'contain'},
  logoPlaceholder: {fontSize: 10},
  flagEmoji: {fontSize: 30},
  logoActions: {flex: 1, gap: 6},

  // Colour swatches
  // Overlays section — visual scoreboard card + layer rows + big add CTA
  sbCard: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
    paddingTop: 14,
    marginBottom: 10,
  },
  sbThumb: {alignItems: 'center', marginBottom: 10},
  sbMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  sbMetaText: {flex: 1},
  sbName: {fontSize: 15, fontWeight: '700'},
  sbSub: {fontSize: 11.5, fontWeight: '600', letterSpacing: 0.6, marginTop: 1},
  sbChange: {fontSize: 13.5, fontWeight: '700'},
  layerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  layerText: {flex: 1},
  layerName: {fontSize: 14, fontWeight: '600'},
  layerCat: {fontSize: 10.5, fontWeight: '700', letterSpacing: 0.8, marginTop: 1},
  addOverlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 2,
  },
  addOverlayText: {fontSize: 15, fontWeight: '800', letterSpacing: 0.3},

  swatchRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  swatchEmpty: {justifyContent: 'center', alignItems: 'center'},
  swatchSelected: {borderWidth: 2.5, transform: [{scale: 1.12}]},
  swatchSlash: {fontSize: 14},

  // Sponsor logos
  sponsorRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 4},
  sponsorThumb: {width: 64, height: 40, borderRadius: 8, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'},
  sponsorImg: {width: '100%', height: '100%'},

  // Common-overlay config list
  commonList: {gap: 14},
  commonHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  commonName: {fontSize: 15, fontWeight: '800'},
  multiline: {minHeight: 72, textAlignVertical: 'top'},
});
