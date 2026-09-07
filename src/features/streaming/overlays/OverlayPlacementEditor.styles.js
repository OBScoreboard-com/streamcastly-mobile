import {StyleSheet} from 'react-native';
import {type} from '../../../theme/typography';

// Fixed viewfinder dark, like the rest of the Go Live screen: these controls
// sit ON the live camera feed and the operator is judging a graphic against it.
export default StyleSheet.create({
  // The encoded frame's rect, given inline by the host (`stagedBox`). NO border
  // and no background of its own — the camera is what is behind the layers, and
  // a box permanently outlined over the shot is the frame guide this screen had
  // removed by request. `frameEdge` puts it back only while something is
  // selected.
  //
  // NOT clipped: a graphic dragged past the edge has to stay visible and
  // draggable back. Clipping it would leave the operator with a layer that is
  // simultaneously off the picture and impossible to grab.
  frame: {position: 'absolute'},
  // The edge, while placing. See the note in the component.
  frameEdge: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 4,
  },
  // Corner ticks, brighter than the border: at a glance they read as a camera
  // frame rather than as a card with a hairline around it.
  tick: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderColor: '#FFFFFF',
  },
  tickTL: {top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2},
  tickTR: {top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2},
  tickBL: {bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2},
  tickBR: {bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2},

  // Rule-of-thirds while placing. Hairline on a camera feed disappears, so these
  // are a real pixel; the centre pair is the snap target and reads brighter.
  gridV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    marginLeft: -0.5,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  gridH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    marginTop: -0.5,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  gridMid: {backgroundColor: 'rgba(77,171,247,0.7)'},

  // The selected layer's outline. Sits exactly on the art's bounds (absolutely
  // filling the same wrapper the gesture moves), so it also shows how big the
  // graphic actually is — several of the web arts carry transparent margin.
  selection: {
    borderWidth: 1.5,
    borderColor: '#4DABF7',
    borderRadius: 3,
  },

  // ── Inspector ──
  // FLOATED over the viewfinder, `bottom` given by the host so it clears the
  // control panel. Absolute rather than in flow, because the frame's geometry
  // must not change when a selection does: sizing the shot around a panel that
  // comes and goes moved the picture under the finger that had just tapped it.
  hud: {
    position: 'absolute',
    left: 14,
    right: 14,
    borderRadius: 14,
    padding: 10,
    gap: 9,
    backgroundColor: 'rgba(11,14,19,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  // DOCKED, in the host's own control panel (Go Live's, while edit mode is on).
  // It drops the floating card's chrome entirely — the panel is already a
  // surface, and a bordered box inside a bordered panel is two plates for one
  // group of controls — and stops being absolutely positioned, because here it
  // is the panel's content rather than something laid over it.
  hudDocked: {
    position: 'relative',
    left: 0,
    right: 0,
    padding: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  hudHead: {flexDirection: 'row', alignItems: 'center', gap: 10},
  hudName: {...type.subStrong, color: '#F5F8FB', flex: 1},
  // The docked slot with nothing selected. Quieter than a layer's name: it is
  // an instruction, and the row it sits in is about to hold a real subject.
  hudHint: {...type.sub, color: '#8A97A5'},
  // The size readout is the pinch's only feedback once the fingers are off it.
  hudScale: {...type.subStrong, color: '#4DABF7'},
  hudDelete: {
    width: 32,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(250,82,82,0.14)',
  },
  // The way out of a selection. Quiet — it closes a panel, it does not act on
  // the broadcast — but a real target, since it is the ONLY way out.
  hudDone: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  hudDoneText: {...type.subStrong, color: '#F5F8FB'},
  hudRow: {flexDirection: 'row', gap: 8},
  hudBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  hudBtnOff: {opacity: 0.4},
  hudBtnText: {...type.subStrong, color: '#F5F8FB'},
  // The two steppers are a single glyph and carry the row's weight; a labelled
  // button next to them should not shout as loudly.
  hudBtnTextWithIcon: {...type.caption, color: '#C5CFD9', fontWeight: '600'},

  // Fixed so a selection fills this slot rather than growing the docked panel
  // (and moving the frame). See OverlayInspector.
  hudEditSlot: {height: 168},
  hudEditFloat: {maxHeight: 220},
  hudEditBody: {gap: 10, paddingTop: 2, paddingBottom: 4},
  hudEmpty: {...type.caption, color: '#8A97A5'},
  hudField: {gap: 6},
  hudFieldLabel: {...type.label, color: '#8A97A5'},
  hudFieldHint: {...type.caption, color: '#8A97A5'},
  hudChipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  hudChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  hudChipOn: {
    backgroundColor: '#1C7ED6',
    borderColor: '#1C7ED6',
  },
  hudChipText: {...type.caption, color: '#C5CFD9'},
  hudChipTextOn: {...type.caption, color: '#FFFFFF'},
  hudNameRow: {flexDirection: 'row', gap: 8},
  hudImageRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  hudImageThumb: {
    width: 48,
    height: 36,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  hudImageThumbImg: {width: '100%', height: '100%'},
  hudImageSample: {...type.caption, color: '#8A97A5'},
  hudImageActions: {flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  hudInput: {
    ...type.sub,
    color: '#F5F8FB',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  hudInputFlex: {flex: 1},
  hudInputMulti: {minHeight: 64, textAlignVertical: 'top'},
  hudInputLocked: {opacity: 0.55},
});
