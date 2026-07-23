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

  // Common-overlay config list
  commonList: {gap: 14},
  commonHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  commonName: {fontSize: 15, fontWeight: '800'},
  multiline: {minHeight: 72, textAlignVertical: 'top'},

  // ── New-stream wizard ──────────────────────────────────────────────
  stepRail: {flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 14, gap: 4},
  stepRailItem: {flex: 1, alignItems: 'center', gap: 5},
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotText: {fontSize: 12, fontWeight: '800'},
  stepDotLabel: {fontSize: 11, fontWeight: '700'},
  stepConnector: {position: 'absolute', top: 13, left: '62%', right: -8, height: 2},

  wizPreview: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    backgroundColor: '#0b0e16',
    marginTop: 10,
    marginBottom: 12,
  },
  wizPreviewImg: {resizeMode: 'cover'},
  wizPreviewEmpty: {...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center'},
  wizPreviewEmptyText: {
    color: '#E6EDF5',
    fontSize: 13,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
  },
  wizFooter: {flexDirection: 'row', gap: 12},
  wizBack: {flex: 1},
  wizNext: {flex: 2},
  setupCard: {gap: 18},
  // Destination row — mirrors StreamSetupScreen's CONNECTION card.
  destRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  destGlyph: {width: 28, alignItems: 'center', justifyContent: 'center'},
  destInfo: {flex: 1, gap: 3},
  destTitle: {fontSize: 15, fontWeight: '700'},
  destStatus: {fontSize: 12.5},
  destAction: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  destActionText: {fontSize: 13, fontWeight: '700'},
  // ── Wizard step 1 (Basics) ──
  basicsCard: {gap: 18},
  typeRow: {flexDirection: 'row', gap: 12},
  typeCard: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  typeCardHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  typeTitle: {fontSize: 15.5, fontWeight: '800'},
  typeSub: {fontSize: 12, lineHeight: 17},
  sportGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  sportTile: {
    flexBasis: '30%',
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 6,
  },
  sportTileText: {fontSize: 12.5, fontWeight: '700', textAlign: 'center'},
});