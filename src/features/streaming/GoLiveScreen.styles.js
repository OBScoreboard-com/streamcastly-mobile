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
  // ...UNTIL the broadcast frame has been measured, after which the feed is
  // given that box instead (width/height/left/top inline) so the picture on
  // screen IS the picture going out. The warning above still holds and is the
  // reason this carries no size of its own: an explicit box is a real layout
  // box, `flex: 1` with nothing to fill is not, and the screen falls back to
  // the in-flow style until there are real numbers to hand it.
  cameraBox: {position: 'absolute'},

  // ── The three-pane pager ────────────────────────────────────────────────
  // Panes are transparent: the camera runs underneath ALL of them, and the side
  // panes get their legibility from the blur + scrim layer rather than from a
  // surface of their own. Width is set inline from the measured root, because a
  // paged ScrollView needs pages exactly one screen wide and `100%` inside a
  // horizontal ScrollView resolves against the content, not the viewport.
  pane: {flex: 1},
  // The dim that rides with the blur. Heavy enough to read body text over a
  // bright court, light enough that the shot is still recognisable — the point
  // of keeping the camera live behind these panes is that you can still frame.
  // Same value as the app's modal surfaces (`panelTint`), deliberately: a pane
  // and a sheet should read as the same material. See ui/FrostedPanel.js.
  paneScrim: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6,9,13,0.62)'},
  paneBody: {flex: 1, paddingHorizontal: 20, gap: 2},
  paneTitle: {...type.title, color: '#F5F8FB'},
  paneSub: {...type.sub, color: '#8A97A5', marginBottom: 6},
  paneScroll: {flex: 1},
  // No gap: the group captions carry the rhythm (they own their own top pad),
  // and a gap on top of that double-spaced every boundary.
  paneScrollContent: {paddingBottom: 28},

  // ── Overlays pane ───────────────────────────────────────────────────────
  // The title block scrolls WITH the grid (it is the list's header) rather than
  // sitting above it: forty tiles is a lot of list, and a pinned two-line
  // explanation would eat the top of every scroll for a sentence that is only
  // read once.
  pickerHead: {gap: 2, paddingBottom: 6},
  // The step after browsing, pinned under the grid. Full width and accent-
  // filled because it is the pane's one forward action — everything else here
  // is a toggle.
  previewCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 10,
    backgroundColor: '#1C7ED6',
  },
  // Dimmed rather than hidden: the button is how you learn placement exists,
  // and a control that appears only once you have done the right thing cannot
  // teach you to do it. Its label says what is missing.
  previewCtaOff: {backgroundColor: 'rgba(255,255,255,0.10)'},
  previewCtaText: {...type.button, color: '#FFFFFF'},

  // ── Settings pane: grouped cards ────────────────────────────────────────
  // A surface, not a divider list. On a BLURRED background a bare divider list
  // has nothing to sit on and the fields read as floating text; the card is
  // what gives the group an edge to belong to. Kept light — this is a chip on
  // the frosted pane, not a solid panel, and the camera has to stay visible.
  group: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.11)',
    backgroundColor: 'rgba(255,255,255,0.055)',
    overflow: 'hidden',
  },
  // Caption OUTSIDE the card. Small caps, and the letterSpacing stays inside
  // type.status's allowance (CLAUDE.md → Typography: wide tracking is for this
  // one preset, not for every heading).
  groupCaption: {
    ...type.status,
    color: '#8A97A5',
    paddingHorizontal: 4,
    paddingTop: 18,
    paddingBottom: 7,
  },
  // Inset from the left so the rule starts under the label rather than cutting
  // the card clean in two — a full-bleed divider reads as a seam between two
  // cards, which is the opposite of what a group is for.
  groupDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 14,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  field: {paddingHorizontal: 14, paddingVertical: 13, gap: 10},
  fieldLabel: {...type.subStrong, color: '#F5F8FB'},
  fieldNote: {...type.caption, color: '#8A97A5', lineHeight: 17},
  // Same amber as the broadcast card's unconfigured state — one warn colour on
  // this screen, so an unset destination looks the same wherever it is stated.
  fieldNoteWarn: {color: '#F59E0B'},
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    // Shorter than `field` on purpose: a one-line row does not need the air a
    // label-plus-chips block does, and matching them made the rows look padded.
    paddingVertical: 12,
  },
  settingsRowText: {flex: 1, gap: 2},

  // Page dots. Absolute over the panes; the active one stretches to a bar
  // rather than just brightening, so the position reads at a glance.
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: {width: 18, height: 6, borderRadius: 3, backgroundColor: '#F5F8FB'},

  // The pager before its opening offset is confirmed. Invisible rather than
  // unmounted: it has to be laid out and scrolled to be positioned at all. One
  // frame of camera with no controls is a screen still coming up; one frame of
  // the wrong page is a screen that jumped. See `positioned` in the screen.
  pagerHidden: {opacity: 0},

  // Tap-to-focus / pinch surface. Absolute so it layers over the in-flow
  // camera without taking flow space, and declared BEFORE the controls in the
  // tree so a tap on a button is not stolen by the viewfinder underneath.
  gestureLayer: {...StyleSheet.absoluteFillObject},
  // Masks the few torn frames a camera switch produces. Near-black rather than
  // pure black so it reads as a shutter over the shot, not as the app dying.
  flipVeil: {...StyleSheet.absoluteFillObject, backgroundColor: '#05070A'},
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

  // No top scrim: the flat band ended in a hard edge that read as a stripe
  // across the feed (measured complaint). Every top-of-viewfinder control
  // carries its own glass-circle background instead, so the camera image
  // stays untinted — the operator judges exposure off it.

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
    // paddingBottom is applied at render — it depends on the safe-area inset
    // and on the floating tab bar's height (see TAB_BAR_SPACE). It used to be a
    // flat 32 here, which only worked while the tab bar occupied layout space.
    gap: 10,
    // No backgroundColor: <FrostedPanel tone="dark"> supplies the surface. The
    // flat rgba(8,11,15,0.88) that used to sit here read as a black plate laid
    // over the bottom third of the shot.
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },

  // ── The panel while the phone is HELD SIDEWAYS ──────────────────────────
  //
  // The window does not rotate (GoLiveScreen: "the layout does not rotate"),
  // but a landscape hold means the operator is framing a wide shot on a tall
  // screen, and the stacked panel — status line, card, chips, button, Cancel —
  // takes a third of that frame. Two columns instead: the FACTS on the left
  // (status line, then the chips it shares a job with), the CARD on the right
  // (where it is going, what it is called). Same controls, same words, about
  // half the height.
  //
  // Nothing here rotates and nothing changes sides: the primary stays under the
  // thumb that was already on it, it just stops being a wide bar of text.
  bottomLand: {paddingHorizontal: 12, gap: 8},
  landTop: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  // The facts column. flex, not a fixed width — the chips are the compressible
  // half of the row, and the card's platform name is not.
  landCol: {flex: 1, gap: 8},
  // Wider than the facts beside it: the destination is the fact this whole card
  // exists for, and it is the one that truncates worst.
  landCard: {flex: 1.35},
  // The chips out of the card and under the status line. They wrap the same way
  // they do inside it; what they lose is the card's own padding, which is what
  // paid for the extra row.
  landFacts: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 2},

  // ── "You turned the phone" notice ──────────────────────────────────────
  // Centred on the viewfinder, not pinned to an edge: it confirms an action the
  // operator just took, so it belongs where they are already looking. Its own
  // dark plate, because it has to be legible over an arbitrary camera image and
  // this screen has no scrim up there.
  holdNotice: {
    position: 'absolute',
    top: '38%',
    left: 32,
    right: 32,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: 'rgba(9,12,17,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  holdNoticeTitle: {...type.subStrong, color: '#F5F8FB'},
  holdNoticeBody: {...type.caption, color: '#8A97A5', textAlign: 'center', lineHeight: 17},
  // The rotation-lock line. Amber, the screen's "something is missing" colour —
  // it points at a device setting rather than an app one, so it should not read
  // like more body copy.
  holdNoticeLock: {
    ...type.caption,
    color: '#F59E0B',
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 4,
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
  // Spent, not hidden: a control that comes and goes as graphics are added is
  // harder to find again than one that is always in the same place.
  railBtnOff: {opacity: 0.4},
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
  // ── The armed pre-flight card ───────────────────────────────────────────
  // One surface, shown only once the primary is armed. The panel's only box, so
  // the eye reads status line → card → button as three clean tiers.
  card: {
    borderRadius: 16,
    // Lifted a touch now that the panel under it is glass rather than a flat
    // near-black plate: 0.06 read as a distinct surface against the slab and
    // all but vanished against the blur.
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  // Three bands, ordered by what it costs to get each one wrong: WHERE it is
  // going, WHAT it is called, HOW it is configured. Dividers rather than three
  // separate surfaces — it is one answer to one question ("am I about to
  // publish this, there?"), and splitting it into cards would make the operator
  // assemble that answer themselves.
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 12,
  },
  destTile: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  // Amber, not red: nothing is broken, something is missing. Red on this
  // screen means live.
  destTileWarn: {borderColor: '#F59E0B', backgroundColor: 'rgba(245,158,11,0.14)'},
  cardHeaderText: {flex: 1, gap: 2},
  // The PLATFORM is the headline. It is the fact a stream cannot recover from.
  cardTitle: {...type.subheading, fontSize: 18, lineHeight: 21, color: '#F5F8FB'},
  cardCaption: {...type.caption, color: '#8A97A5'},
  cardCaptionWarn: {color: '#F59E0B'},
  cardDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 12,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  cardBroadcastTitle: {...type.body, color: '#C5CFD9', flex: 1},

  // The fact chips. They WRAP: five of them will not fit one line on a small
  // phone, and truncating a pre-flight check defeats its purpose. Quieter than
  // the choice chips in the Settings pane — these state what IS, they are not a
  // set to pick from, so nothing here is ever "selected".
  factRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  factText: {...type.caption, color: '#C5CFD9', fontWeight: '600'},
  // Zero overlays is stated, not hidden — but it is an absence, so it reads as
  // one rather than sitting at the same weight as a real value.
  factTextMuted: {color: '#8A97A5', fontWeight: '500'},

  // ── Control sheets (@gorhom/bottom-sheet) ──
  sheetBg: {backgroundColor: '#131A22', borderTopLeftRadius: 20, borderTopRightRadius: 20},
  sheetHandle: {backgroundColor: 'rgba(255,255,255,0.22)', width: 38, height: 4},
  sheetContent: {paddingHorizontal: 16, gap: 8},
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

  // ── The settings pane's inline controls ─────────────────────────────────
  //
  // The pane used to be one control repeated: 32 pill chips in wrapped rows,
  // every setting the same shape, ~2.4 viewports tall. Each setting now takes
  // the SHAPE OF ITS DATA — a glyph rail for the sport, a segmented tray for
  // small exclusive sets, a −/+ stepper for ordered values whose labels are too
  // long to show all at once — and hangs off the row's right edge beside its
  // label. Fewer, larger shapes also hold up better over the blurred live
  // camera than many small detached ones: a tray reads as one object.

  // One setting, one line: label left, control right. The note spans under the
  // whole row. NOT pressable itself (unlike settingsRow) — the control is the
  // target, and making the row a button too would put two answers under one
  // finger.
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  controlRowLabel: {...type.subStrong, color: '#F5F8FB', flexShrink: 1},
  controlNote: {
    ...type.caption,
    color: '#8A97A5',
    lineHeight: 17,
    paddingHorizontal: 14,
    paddingBottom: 11,
    marginTop: -4,
  },

  // Content-hugging variant of the segmented bar, for sitting inside a row.
  // The sheet's own segmentBar stretches (flex:1 cells) and its selected cell
  // is solid #1C7ED6 — five solid blue blocks down one pane would shout, so
  // the inline cells take the pane's quieter selected-chip language instead.
  // Every cell carries a transparent border so selection swaps colour without
  // shifting the text a pixel.
  segmentBarHug: {
    flexDirection: 'row',
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: 3,
    gap: 3,
  },
  segmentBtnHug: {
    minWidth: 44,
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentBtnHugOn: {backgroundColor: 'rgba(28,126,214,0.30)', borderColor: '#4DABF7'},

  // The [−  value  +] pill, for ordered sets whose labels cannot all be shown
  // at once ("Best of 5", "2.5 Mbps", five-option point targets). It steps over
  // the OPTION ARRAY, never arithmetic, so it can only land on legal values.
  // The 32pt buttons are under the 44pt target floor — the component carries
  // hitSlop to make up the difference; do not remove one without the other.
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  stepBtn: {width: 32, height: 32, alignItems: 'center', justifyContent: 'center'},
  stepBtnText: {...type.bodyStrong, color: '#C5CFD9', lineHeight: 20},
  stepBtnDim: {opacity: 0.35},
  stepValue: {
    ...type.subStrong,
    color: '#F5F8FB',
    minWidth: 68,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },

  // The sport rail: five glyph tiles in ONE non-scrolling row, between the
  // Match caption and its card. Outside the card because the sport GENERATES
  // the rows below it (formatControls), so it should not read as their peer.
  // Deliberately not a nested horizontal ScrollView — this pane lives inside a
  // horizontal pager, and this file is already scarred by that fight (see the
  // gesture-surface and holdPager notes). Equal-flex tiles always fit.
  sportRail: {flexDirection: 'row', gap: 8, marginBottom: 10},
  sportTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 2,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  sportTileOn: {backgroundColor: 'rgba(28,126,214,0.22)', borderColor: '#4DABF7'},
  sportTileLabel: {
    ...type.caption,
    fontSize: 10,
    lineHeight: 12,
    color: '#8A97A5',
    textAlign: 'center',
  },
  sportTileLabelOn: {color: '#F5F8FB'},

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
  // ── The action row: [overlays] [ READY ] [settings] ─────────────────────
  // Centred, with generous space either side of the primary. The gap is what
  // does the work: too tight and the three read as a segmented control, too
  // wide and the icons stop belonging to the same row.
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 22,
    paddingTop: 2,
  },
  // Sideways the primary is a square rather than a bar, so the row would bunch
  // into a 230pt cluster in the middle of the panel. Widening the gap keeps the
  // three controls as far apart under a sideways grip as they were under an
  // upright one — the point of the spacing is thumb separation, not symmetry.
  actionRowLand: {gap: 44},
  // Bare glyphs, no chrome. They sit on the bottom panel, which already gives
  // them their contrast, and a ring around each one turns two quiet shortcuts
  // into two more buttons competing with the primary. This is how the reference
  // (Prism Live) draws its flanking controls too.
  roundAction: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A circle because it carries a count — one of the few places the pill shape
  // means something (CLAUDE.md → Shape and depth).
  roundActionBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1C7ED6',
    borderWidth: 1.5,
    borderColor: '#0B0E13',
  },
  roundActionBadgeText: {...type.caption, color: '#FFFFFF', fontWeight: '800'},

  // Wide, short and centred — the proportions of the reference's Ready button,
  // which is roughly 40% of the screen. Wide enough to be the obvious thing in
  // the row, short enough that the viewfinder above it still owns the screen.
  //
  // Soft rectangle, NOT the reference's capsule: CLAUDE.md reserves radius 999
  // for badges, dots and crests, and one exception here would be the start of
  // everything being a capsule again. It is the single deviation from the
  // reference and it is one number if you want it back.
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    minWidth: 190,
    paddingVertical: 16,
    paddingHorizontal: 28,
    borderRadius: 16,
  },
  // HELD SIDEWAYS: a square with a glyph in it. The 190pt minimum existed to
  // fit the word; with the word gone it would only be dead white space, and a
  // bar that wide with a single small glyph in the middle reads as a button
  // that lost its label. Still 60pt on the short side — well over the 44pt
  // target minimum, and this is the one control that must not be missed.
  primaryLand: {minWidth: 0, width: 76, height: 60, paddingHorizontal: 0, paddingVertical: 0},
  // AT REST: white, and it says READY. A neutral state that claims nothing —
  // the button is not the trigger yet, so it does not wear the trigger colour.
  primaryIdle: {backgroundColor: '#FFFFFF'},
  // ARMED: red, and it says GO LIVE. Red on this screen means "you are live",
  // so the button only takes it at the moment it genuinely is the trigger.
  primaryArmed: {backgroundColor: '#E5484D'},
  // Amber, not red: nothing is broken, something is missing.
  primarySetup: {backgroundColor: '#F59E0B'},
  // Resolving the ingest is a network round-trip. Dim rather than grey out:
  // the button is still the thing happening, it just isn't ready yet.
  primaryBusy: {opacity: 0.75},
  // Dark text is the DEFAULT here, because two of the three states (white,
  // amber) are light fills. Only the armed red flips it.
  primaryText: {...type.button, color: '#0B0E13', fontWeight: '700'},
  primaryTextOnDark: {color: '#FFFFFF'},

  // Cancel: centred under the button, on its own line. Plain text, because the
  // way OUT of an armed state must be unmistakable but must not look like a
  // second action competing with GO LIVE.
  armCancelTap: {alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 24},
  armCancel: {...type.bodyStrong, color: '#C5CFD9'},

});
