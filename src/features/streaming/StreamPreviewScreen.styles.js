import {StyleSheet} from 'react-native';

// Preview screen mirrors StreamScreen's dark look (a glowing phone makes for
// poor live video) but treats the feed as a real "broadcast stage": charcoal
// canvas, a softly-glowing frame, glow-ring snap spots, a lifted scoreboard,
// and a single cohesive control panel on the right. Landscape-locked.
//
// Local palette (intentionally not theme-aware):
//   charcoal #0B0E13 · warm white #F4F2EE · muted #99A1AB
//   blue (active/secondary) #4DABF7 · live red #F23B47
export default StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0B0E13'},

  // Top-left back-button row; the stage + panel sit below it.
  topBar: {height: 44, flexDirection: 'row', alignItems: 'center', marginBottom: 8},
  // The frame (left) + control panel (right), pushed below the back row.
  // Centred so both containers share the frame's height exactly.
  body: {flex: 1, flexDirection: 'row', gap: 16, alignItems: 'center'},

  // ── Left: framed broadcast stage ────────────────────────────────────────
  previewArea: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  frame: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#06080B',
    // Soft glow so the stage reads as a lit viewport, not a flat box.
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 26,
    shadowOffset: {width: 0, height: 12},
    elevation: 12,
  },

  // 6 broadcast snap spots — glow rings; active fills blue with a glow.
  anchorDot: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  anchorDotActive: {
    backgroundColor: 'rgba(77,171,247,0.22)',
    borderColor: '#4DABF7',
    shadowColor: '#4DABF7',
    shadowOpacity: 0.9,
    shadowRadius: 10,
    shadowOffset: {width: 0, height: 0},
  },
  anchorDotCore: {width: 8, height: 8, borderRadius: 4, backgroundColor: '#4DABF7'},

  // The draggable overlay sits above the snap spots; translate is driven by
  // the PanResponder via Animated.
  overlayDrag: {position: 'absolute', top: 0, left: 0, zIndex: 6},
  // A soft rounded chrome + shadow lifts the board off the feed and signals
  // "grabbable" without the cheap dashed look.
  overlayHandle: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 10,
    padding: 3,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 10,
  },

  // ── Right: cohesive control panel ───────────────────────────────────────
  panel: {
    backgroundColor: 'rgba(255,255,255,0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 20,
    padding: 16,
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  title: {color: '#F4F2EE', fontSize: 18, fontWeight: '800', letterSpacing: -0.3},
  subtitle: {color: '#99A1AB', fontSize: 12.5, lineHeight: 18, marginTop: 6},
  divider: {height: 1, backgroundColor: 'rgba(255,255,255,0.09)', marginVertical: 16},
  panelLabel: {color: '#8A929C', fontSize: 10, fontWeight: '800', letterSpacing: 1.4, marginBottom: 8},
  posChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(77,171,247,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(77,171,247,0.32)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  posChipDot: {width: 7, height: 7, borderRadius: 4, backgroundColor: '#4DABF7'},
  posChipText: {color: '#9FD0F7', fontSize: 13, fontWeight: '700', letterSpacing: 0.2},

  // Hero action — brightest element on the screen.
  goLiveBtn: {
    backgroundColor: '#F23B47',
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#F23B47',
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: {width: 0, height: 8},
    elevation: 12,
  },
  goLiveBtnBusy: {opacity: 0.7},
  liveDotWrap: {width: 11, height: 11, alignItems: 'center', justifyContent: 'center'},
  liveHalo: {
    position: 'absolute',
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#fff',
  },
  liveDot: {width: 9, height: 9, borderRadius: 5, backgroundColor: '#fff'},
  goLiveBtnText: {color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 1.5},
});
