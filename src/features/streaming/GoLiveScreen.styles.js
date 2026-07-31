import {StyleSheet} from 'react-native';
import {type} from '../../theme/typography';

// Unthemed dark, like StreamScreen (CLAUDE.md → Theming). This screen is a
// viewfinder: the operator judges exposure and framing off the feed, so the
// chrome stays fixed dark regardless of the app theme rather than washing the
// preview in a light surface. Colour values are kept in the house palette by
// hand.
//
// The TYPE SCALE, however, is not exempt. CLAUDE.md carves out the live
// StreamScreen from theming (a colour rule) and broadcast graphics from the
// scale; neither covers this screen, and the previous version had invented its
// own sizes at 10/11/12/13/14/15/16/17 with no relation to type.js. Sizes now
// come from `type` and only layout lives here.
export default StyleSheet.create({
  root: {flex: 1, backgroundColor: '#000'},
  // IN-FLOW, not absolute. The native view sizes its AVCaptureVideoPreviewLayer
  // from `bounds` at attach time (CameraPreviewManager.attachSession), so it
  // needs a real layout box. Every other element on this screen is absolutely
  // positioned over it; when the camera was absolute too, nothing established
  // its size and the layer attached at 0x0 — no error, no image, and
  // startPreview still resolving true. StreamScreen never hit this because its
  // preview sits inside a flex parent. Keep this flex:1 and in the flow.
  camera: {flex: 1},

  // Tap-to-focus / pinch surface. Absolute so it layers over the in-flow
  // camera without taking flow space, and declared BEFORE the controls in the
  // tree so a tap on a button is not stolen by the viewfinder underneath.
  gestureLayer: {...StyleSheet.absoluteFillObject},
  reticle: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
  },

  // Absolute: this layers OVER the in-flow camera, it must not take flow space.
  cameraFallback: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 8,
  },
  cameraFallbackDenied: {backgroundColor: '#0B0E13'},
  cameraFallbackWaiting: {backgroundColor: 'rgba(11,14,19,0.35)'},
  fallbackTitle: {...type.subheading, color: '#F5F8FB'},
  fallbackBody: {...type.sub, color: '#8A97A5', textAlign: 'center'},

  // Gradient stand-in. A flat scrim rather than a gradient dependency: it only
  // has to keep the frame tag legible over an unpredictable camera image. The
  // bottom no longer needs one — the control panel is opaque.
  scrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 132,
    backgroundColor: 'rgba(5,9,13,0.55)',
  },

  // Grouped panel rather than rows floating on a scrim: it reads as one
  // control surface, and the rounded top edge separates chrome from viewfinder
  // without a hard line across the shot.
  //
  // NOTE the bottom padding is a plain constant, not `insets.bottom + 14`.
  // This screen lives inside the tab navigator, whose bar already consumes the
  // bottom safe-area inset (AppNavigator sets height 72 + insets.bottom), so
  // adding it again here padded ~34pt of dead space under the buttons on every
  // notched device.
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    // Clears the raised GO LIVE tab circle (22px above the bar edge) so the
    // CTA never collides with it.
    paddingBottom: 32,
    gap: 10,
    backgroundColor: 'rgba(8,11,15,0.88)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },

  // Floating corner control over the viewfinder (Advanced setup).
  topBtn: {
    position: 'absolute',
    left: 12,
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11,14,19,0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  grabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginBottom: 2,
  },

  // ── Broadcast frame guide ──
  guideLayer: {...StyleSheet.absoluteFillObject},
  frame: {position: 'absolute'},
  thirdV: {position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.16)'},
  thirdH: {position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.16)'},
  thirdVA: {left: '33.333%'},
  thirdVB: {left: '66.666%'},
  thirdHA: {top: '33.333%'},
  thirdHB: {top: '66.666%'},
  // Corner ticks read as a camera guide; a full border would read as a UI box.
  corner: {position: 'absolute', width: 20, height: 20, borderColor: 'rgba(255,255,255,0.85)'},
  cornerTL: {top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 3},
  cornerTR: {top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 3},
  cornerBL: {bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 3},
  cornerBR: {bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 3},
  frameTag: {
    ...type.status,
    position: 'absolute',
    top: 6,
    left: 28,
    color: 'rgba(255,255,255,0.72)',
  },

  // ── Camera rail ──
  rail: {position: 'absolute', right: 12, gap: 8, alignItems: 'center'},
  railBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11,14,19,0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  railBtnOn: {backgroundColor: '#1C7ED6', borderColor: '#4DABF7'},
  railText: {...type.caption, color: '#C5CFD9', fontWeight: '700'},
  railTextOn: {color: '#FFFFFF'},

  // ── Readiness strip ──
  // Collapsed it is a single quiet LINE (no box — boxes are spent on the
  // broadcast card); expanded it gains a surface for the per-check list.
  readiness: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  readinessExpanded: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  readinessHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  readinessDot: {width: 8, height: 8, borderRadius: 999},
  readinessText: {...type.caption, color: '#C5CFD9', flex: 1},
  readinessToggle: {...type.caption, color: '#4DABF7', fontWeight: '600'},
  readinessBody: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
    paddingTop: 10,
  },
  readinessRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 9},
  readinessRowText: {flex: 1, gap: 1},
  readinessRowTitle: {...type.caption, color: '#F5F8FB', fontWeight: '600'},
  readinessRowDetail: {...type.caption, color: '#8A97A5', fontWeight: '400'},
  recheck: {alignSelf: 'flex-start'},
  recheckText: {...type.caption, color: '#4DABF7', fontWeight: '600'},

  // ── Broadcast card ──
  // ONE surface for everything the stream will be: destination + title on
  // top, the technical spec strip below a hairline. The panel's only box, so
  // the eye reads status line → card → CTA as three clean tiers.
  card: {
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  destTap: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10},
  destTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  // Amber, not red: nothing is broken, something is missing. Red on this
  // screen means live.
  destTileWarn: {borderColor: '#F59E0B', backgroundColor: 'rgba(245,158,11,0.14)'},
  cardHeaderText: {flex: 1, gap: 1},
  cardTitle: {...type.bodyStrong, color: '#F5F8FB'},
  cardCaption: {...type.caption, color: '#8A97A5'},
  cardCaptionWarn: {color: '#F59E0B'},
  cardEdit: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  cardDivider: {height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.12)'},

  // Spec strip: three cells sharing the card, separated by hairlines.
  specRow: {flexDirection: 'row', alignItems: 'stretch'},
  specCell: {flex: 1, alignItems: 'center', paddingVertical: 9, gap: 1},
  specDivider: {width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.12)'},
  specValue: {...type.subStrong, color: '#F5F8FB', fontWeight: '700'},
  specCaption: {...type.caption, color: '#8A97A5'},

  // ── Control sheets ──
  sheetRoot: {flex: 1, justifyContent: 'flex-end'},
  sheetBackdrop: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)'},
  sheet: {
    backgroundColor: '#131A22',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
    // The sport sheet lists every sport; capping the sheet keeps it from
    // covering the viewfinder entirely on a small phone.
    maxHeight: '70%',
  },
  sheetScroll: {flexGrow: 0},
  sheetScrollContent: {gap: 8, paddingBottom: 4},
  sheetHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  sheetTitle: {...type.heading, color: '#F5F8FB'},
  sheetDone: {...type.button, color: '#4DABF7'},
  sheetNote: {...type.caption, color: '#8A97A5', lineHeight: 17, paddingHorizontal: 4, paddingVertical: 6},
  // Uppercase group label inside the Format & Quality sheet. letterSpacing
  // stays within the type.status allowance (small caps rule).
  sheetSection: {
    ...type.status,
    color: '#8A97A5',
    paddingHorizontal: 4,
    paddingTop: 10,
    paddingBottom: 2,
  },
  titleInput: {
    ...type.body,
    color: '#F5F8FB',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  descInput: {minHeight: 76, textAlignVertical: 'top'},
  thumbPreview: {width: 56, height: 32, borderRadius: 6, backgroundColor: '#000'},

  // Choice chips — one-line option groups inside sheets.
  chipGroup: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  choiceChip: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  choiceChipOn: {backgroundColor: 'rgba(28,126,214,0.22)', borderColor: '#4DABF7'},
  choiceChipText: {...type.sub, color: '#C5CFD9', fontWeight: '600'},
  choiceChipTextOn: {color: '#F5F8FB'},

  // Segmented mode switch (Broadcast details: New stream | Scheduled).
  segmentBar: {
    flexDirection: 'row',
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: 3,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 9,
  },
  segmentBtnOn: {backgroundColor: '#1C7ED6'},
  segmentText: {...type.subStrong, color: '#8A97A5', fontWeight: '600'},
  segmentTextOn: {color: '#FFFFFF'},

  sheetBusyRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  sheetRowOn: {borderColor: '#4DABF7', backgroundColor: 'rgba(28,126,214,0.16)'},
  sheetRowText: {flex: 1, gap: 2},
  sheetRowLabel: {...type.bodyStrong, color: '#C5CFD9'},
  sheetRowLabelOn: {color: '#F5F8FB'},
  sheetRowSub: {...type.caption, color: '#8A97A5'},

  // Soft rectangle, not a capsule — it's a button, and the pill shape is spent
  // on the status dot above. Full width: the one primary action on the screen.
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
    borderRadius: 14,
  },
  ctaLive: {backgroundColor: '#E5484D'},
  ctaSetup: {backgroundColor: '#F59E0B'},
  // Resolving the ingest is a network round-trip. Dim rather than grey out:
  // the button is still the thing happening, it just isn't ready yet.
  ctaBusy: {opacity: 0.75},
  ctaText: {...type.button, color: '#FFFFFF', fontWeight: '700'},
  ctaTextSetup: {color: '#0B0E13'},
});
