import {StyleSheet} from 'react-native';
import {type} from '../../theme/typography';

// Layout only — every colour is applied inline from the theme palette at
// render time (plus the fixed broadcast-design constants in content.js).
export default StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  bold: {fontWeight: '700'},
  centerText: {textAlign: 'center', maxWidth: '100%'},
  hidden: {opacity: 0},

  // ---- Top bar -----------------------------------------------------------
  // back · chapter segments · one text action. Chrome should be the quietest
  // thing on the screen in a funnel; the previous logo header + glowing comet
  // bar took two stacked rows to say less than this one does.
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingBottom: 18,
  },
  topBack: {width: 24, alignItems: 'flex-start', justifyContent: 'center'},
  segments: {flex: 1, flexDirection: 'row', gap: 4},
  segment: {flex: 1, height: 3, borderRadius: 1.5, overflow: 'hidden'},
  segmentFill: {height: 3, borderRadius: 1.5},
  segmentDone: {width: '100%'},
  // Fixed width so the segments don't resize as the action appears and goes.
  topAction: {width: 42, alignItems: 'flex-end'},
  topActionText: type.subStrong,

  // step scroll shell
  scroll: {flexGrow: 1, paddingTop: 4},
  stepNo: {...type.label, marginBottom: 14},

  preview: {marginBottom: 22},

  // intro hero visuals
  heroWrap: {alignItems: 'center', marginTop: 18, marginBottom: 26},
  heroCenter: {alignItems: 'center', gap: 2},
  platRow: {flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 26},
  platChip: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: {width: 0, height: 4},
    elevation: 4,
  },
  platMore: type.status,
  flowRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26},
  flowStep: {alignItems: 'center', gap: 7, width: 76},
  flowIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowLabel: type.caption,
  // ── Photographic hero (intro steps) ─────────────────────────────────────
  // No aspectRatio and no fixed height: HeroPhoto sizes it from the WINDOW, so
  // the picture grows with the device instead of leaving a band of dead space
  // above it on a tall phone. See the note on that component.
  // See the note in HeroPhoto: without this the Reveal wrapper hugs its child
  // under a centring parent and the `100%` below resolves to nothing.
  heroPhotoReveal: {alignSelf: 'stretch', width: '100%'},
  heroPhoto: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 24,
    // Neutral shadow, not the accent glow the logo tile used. A photograph
    // carries its own colour; lighting it from underneath in brand blue is the
    // kind of thing that reads as a template.
    shadowOpacity: 0.3,
    shadowRadius: 22,
    shadowOffset: {width: 0, height: 12},
    elevation: 10,
  },
  heroPhotoImg: {width: '100%', height: '100%'},
  // Bottom third only. A fade over the whole image would grey the subject;
  // this just lands the picture on the page.
  heroPhotoFade: {position: 'absolute', left: 0, right: 0, bottom: 0, height: '38%'},

  heroBadge: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    shadowOpacity: 0.5,
    shadowRadius: 22,
    shadowOffset: {width: 0, height: 0},
    elevation: 6,
  },

  // type
  eyebrow: {...type.status, textTransform: 'uppercase', marginBottom: 10},
  // The funnel's headlines are the product's voice — they get the display
  // face at a size that actually carries a screen.
  headline: {...type.hero, fontSize: 33, lineHeight: 36, marginBottom: 10, maxWidth: 560},
  subline: {...type.body, fontSize: 16, lineHeight: 24, maxWidth: 520},
  spacer: {flex: 1, minHeight: 20},
  // The LEADING spacer on the photo steps. Lighter than the trailing one on
  // purpose: with equal spacers the block sits dead centre, which reads as
  // sagging, and the gap lands above the image where it is most visible. Same
  // reasoning as `lead` below, one step further.
  spacerTight: {flex: 0.5, minHeight: 8},
  // Deliberately lighter than `spacer` so centred steps sit above the optical
  // centre rather than dead in the middle, which always reads as sagging.
  lead: {flex: 0.85},
  ctaWrap: {width: '100%'},
  cta: {width: '100%', marginTop: 18},

  // option rows / grids
  opts: {gap: 12, marginTop: 22},
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 17,
  },
  optLabel: {...type.bodyStrong, flex: 1},
  optGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 22,
  },
  optGridItem: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 12,
    minHeight: 126,
    paddingVertical: 18,
    paddingHorizontal: 10,
  },
  optIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optGridLabel: {...type.subStrong, flex: 0, textAlign: 'center'},
  stepNum: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: type.subheading,

  // review card
  review: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    paddingTop: 14,
    marginTop: 22,
  },
  // Pulled tight to the quote it opens, so it reads as punctuation rather
  // than as a stray character on its own line.
  quoteMark: {...type.hero, fontSize: 46, lineHeight: 48, opacity: 0.5, marginBottom: -12},
  reviewText: {...type.body, fontSize: 16, lineHeight: 25},
  reviewFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: type.subStrong,
  reviewWho: {...type.subStrong, flex: 1},
  stars: {flexDirection: 'row', gap: 2},

  // transition float zone — a row laid out as an arc via per-chip marginTop
  floatZone: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    height: 116,
    marginTop: 4,
    marginBottom: 30,
  },
  floatItem: {alignItems: 'center'},
  floatChip: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // analyzing ring
  ringWrap: {alignSelf: 'center', marginTop: 30, marginBottom: 16, alignItems: 'center', justifyContent: 'center'},
  pct: {...type.hero, position: 'absolute', fontSize: 38, lineHeight: 40},
  buildTask: {...type.sub, textAlign: 'center', marginBottom: 4},

  // board picker
  boardList: {gap: 14, marginTop: 22},
  boardCard: {
    borderWidth: 1.5,
    borderRadius: 12,
    overflow: 'hidden',
    padding: 14,
    paddingBottom: 12,
  },
  boardThumb: {alignItems: 'center', marginBottom: 12},
  boardMeta: {flexDirection: 'row', alignItems: 'center', gap: 10},
  boardText: {flex: 1},
  ovlSelected: {
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 5,
  },
  ovlLabel: type.bodyStrong,
  ovlSub: {...type.caption, marginTop: 2},
  moreDesigns: {...type.sub, marginTop: 14},

  // customize
  formCol: {gap: 20, marginTop: 22},
  field: {},
  fieldLabel: {...type.label, marginBottom: 8},
  fieldHint: {...type.caption, marginTop: -6},
  colorField: {gap: 8},

  // studio + scoring
  scoringCol: {gap: 14, marginTop: 22},
  descInput: {minHeight: 76, textAlignVertical: 'top'},
  // fieldHint carries a negative top margin to hug form fields; the quality
  // step's orientation blurb sits under a ChipRow and needs clearance instead.
  orientationBlurb: {marginTop: 4},
  // The stream-type explainer sits under the option cards, not under a form
  // field — it needs clearance, not fieldHint's negative hug.
  typeHint: {marginTop: 14},
  // success: the composited stack renders into a fixed 16:9 stage.
  successStage: {alignSelf: 'center'},

  // destination
  destGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 22},
  destTile: {
    width: '47%',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 8,
  },
  destTileLabel: {...type.subStrong},
  destConnected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  destConnectedText: {...type.subStrong, flex: 1},
  destConnectBtn: {marginTop: 14},
  destEditText: {...type.subStrong},
  destKeyLink: {alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 8},
  destKeyLinkText: {...type.sub},
  destKeyHint: {marginTop: 12},

  // signup — "here is what you're saving"
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginTop: 22,
  },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: {flex: 1},
  summaryTitle: type.bodyStrong,
  summarySub: {...type.caption, marginTop: 2},

  // signup
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 15,
    marginTop: 22,
  },
  googleLabel: type.buttonLg,
  dim: {opacity: 0.5},
  orRow: {flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 16},
  orLine: {flex: 1, height: 1},
  orText: type.sub,
  laterBtn: {marginTop: 6},
  fineprint: {...type.caption, lineHeight: 18, textAlign: 'center', marginTop: 12},

  // promise list
  promiseItem: {borderWidth: 1, alignItems: 'flex-start'},
  promiseText: {...type.bodyStrong, flex: 1, lineHeight: 22},

  // pricing
  priceHead: {alignItems: 'center', marginBottom: 22},
  billToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 4,
    marginTop: 18,
  },
  billBtn: {borderRadius: 9, paddingVertical: 9, paddingHorizontal: 20},
  billText: type.subStrong,
  saveTag: type.status,
  plan: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 22,
    paddingTop: 24,
    marginBottom: 20,
  },
  planRec: {
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: {width: 0, height: 8},
    elevation: 6,
  },
  planBadge: {
    position: 'absolute',
    top: -12,
    alignSelf: 'center',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 14,
  },
  planBadgeText: {...type.status, color: '#FFFFFF'},
  planName: type.heading,
  planDesc: {...type.sub, marginTop: 3},
  planPrice: {...type.hero, fontSize: 36, lineHeight: 38, marginTop: 10},
  planPer: type.subStrong,
  planNote: {...type.caption, marginTop: 2},
  planCta: {marginTop: 14},
  planFeats: {marginTop: 16, paddingTop: 14, borderTopWidth: 1, gap: 9},
  planFeat: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  planFeatText: {...type.body, flex: 1, fontSize: 14, lineHeight: 19},
  skipRow: {alignItems: 'center', paddingVertical: 10},
  skipPlanText: type.subStrong,
  trust: {...type.sub, textAlign: 'center', marginTop: 8},

  // success
  successTitleRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  planLine: {fontWeight: '700', marginTop: 14},

  // offer modal
  veil: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  offer: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 16,
    borderWidth: 1,
    padding: 30,
    alignItems: 'center',
  },
  offerIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  offerBig: {...type.title, textAlign: 'center'},
  offerFifty: {...type.hero, fontSize: 52, lineHeight: 56, letterSpacing: -0.8, marginVertical: 2},
  offerPrice: {...type.body, textAlign: 'center'},
  strike: {textDecorationLine: 'line-through'},
  offerTimer: {...type.subStrong, marginTop: 8, fontVariant: ['tabular-nums']},
  offerCta: {width: '100%', marginTop: 14},
});
