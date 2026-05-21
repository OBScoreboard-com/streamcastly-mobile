// Shared mapping between the 6-point overlay anchor identifier and the RN
// absolute-position style. Used by StreamPreviewScreen (positioning the
// on-screen preview) and StreamScreen (positioning the live on-screen
// scoreboard). The native compositing pipeline applies the same anchor
// to the burned-in stream, so all three stay in sync.
//
// Anchor values:
//   'top-left' | 'top-center' | 'top-right'
//   'bottom-left' | 'bottom-center' | 'bottom-right'

export const OVERLAY_POSITIONS = [
  'top-left', 'top-center', 'top-right',
  'bottom-left', 'bottom-center', 'bottom-right',
];

export const DEFAULT_OVERLAY_POSITION = 'bottom-left';

export function anchorStyle(position, insets = {top: 0, bottom: 0, left: 0, right: 0}) {
  const v = 12;
  const top = (insets.top || 0) + v;
  const bottom = (insets.bottom || 0) + v;
  const left = (insets.left || 0) + v;
  const right = (insets.right || 0) + v;
  // zIndex 5 keeps the overlay above the camera preview but below the
  // top/bottom control panels (zIndex 10+).
  const base = {position: 'absolute', zIndex: 5};
  switch (position) {
    case 'top-left':      return {...base, top, left};
    case 'top-center':    return {...base, top, left: 0, right: 0, alignItems: 'center'};
    case 'top-right':     return {...base, top, right};
    case 'bottom-left':   return {...base, bottom, left};
    case 'bottom-center': return {...base, bottom, left: 0, right: 0, alignItems: 'center'};
    case 'bottom-right':  return {...base, bottom, right};
    default:              return {...base, bottom, left};
  }
}
