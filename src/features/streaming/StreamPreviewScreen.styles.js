import {StyleSheet} from 'react-native';

// Preview screen mirrors StreamScreen's dark, untheme'd look — a glowing
// phone makes for poor live video, so this screen is intentionally not
// theme-aware. Landscape-locked: a framed broadcast preview on the left, a
// control column on the right.
export default StyleSheet.create({
  root: {flex: 1, flexDirection: 'row', backgroundColor: '#000'},

  // ── Left: framed broadcast preview ──────────────────────────────────────
  previewArea: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  frame: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: '#000',
  },

  // 6 anchor targets drawn inside the frame.
  anchorDot: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    zIndex: 4,
  },
  anchorDotActive: {
    backgroundColor: '#1565C0',
    borderColor: '#1565C0',
  },

  // The draggable overlay sits above the anchor dots; translate is driven by
  // the PanResponder via Animated.
  overlayDrag: {position: 'absolute', top: 0, left: 0, zIndex: 6},
  // Dashed chrome signals "this is grabbable" without obscuring the score.
  overlayHandle: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.55)',
    borderRadius: 8,
    padding: 2,
  },

  // ── Right: control column ───────────────────────────────────────────────
  controls: {justifyContent: 'space-between', paddingLeft: 12},
  controlsTop: {gap: 10},
  backBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 6,
  },
  backBtnText: {color: '#fff', fontSize: 13, fontWeight: '600'},
  title: {color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 2},
  helper: {color: '#888', fontSize: 11, lineHeight: 16},
  posLabel: {color: '#bbb', fontSize: 12, fontWeight: '700', letterSpacing: 0.5},

  goLiveBtn: {
    backgroundColor: '#D32F2F',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  goLiveBtnBusy: {opacity: 0.7},
  goLiveBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 2,
  },
});
