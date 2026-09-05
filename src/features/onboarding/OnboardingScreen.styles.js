import {StyleSheet} from 'react-native';
import {type} from '../../theme/typography';

// Layout only — every colour is applied inline from the theme palette at
// render time.
export default StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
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

  // intro hero visuals
  heroCenter: {alignItems: 'center', gap: 2},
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

  // type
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

  // board / overlay picker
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
  ovlGrid: {gap: 12, marginTop: 22},
  ovlRow: {flexDirection: 'row', gap: 12},
  ovlRowFill: {flex: 1},
  fieldHint: {...type.caption, marginTop: -6},
  // The stream-type explainer sits under the option cards, not under a form
  // field — it needs clearance, not fieldHint's negative hug.
  typeHint: {marginTop: 14},
});
