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

// ── Free placement (web parity) ─────────────────────────────────────────────
// The web stores an overlay's placement as {x, y, scale} — the graphic's
// top-left corner as a FRACTION of the frame, plus a size multiplier. Mobile
// shipped with six named anchors, and those still work: an instance's
// `position` is either one of the anchor strings above (flex-aligned by the
// compositor, which is what keeps a bar hugging the frame edge no matter its
// height) or a {x, y} object once the user has dragged it somewhere specific.
//
// Scale is independent of that choice and multiplies the catalog's widthFrac,
// so a board can be resized whether or not it has been dragged.

export const MIN_OVERLAY_SCALE = 0.4;
export const MAX_OVERLAY_SCALE = 2;
export const DEFAULT_OVERLAY_SCALE = 1;

/** True when `position` is a dragged {x, y} rather than a named anchor. */
export function isFreePosition(position) {
  return !!position && typeof position === 'object' && typeof position.x === 'number';
}

/** The anchor name for an instance, or null once it has been freely placed. */
export function anchorOf(position) {
  return typeof position === 'string' ? position : null;
}

/** Clamp a dragged position so a layer can never be dragged fully off-frame. */
export function clampFreePosition({x, y}) {
  return {
    x: Math.min(1, Math.max(-0.25, x)),
    y: Math.min(1, Math.max(-0.25, y)),
  };
}

export function clampScale(scale) {
  // null / undefined / '' must fall back to full size, NOT clamp to the minimum
  // — `Number(null)` is 0, which is finite, so this guard has to come first.
  // Saved data predating per-instance scale carries exactly those values.
  if (scale == null || scale === '') return DEFAULT_OVERLAY_SCALE;
  const n = Number(scale);
  if (!Number.isFinite(n)) return DEFAULT_OVERLAY_SCALE;
  return Math.min(MAX_OVERLAY_SCALE, Math.max(MIN_OVERLAY_SCALE, n));
}

/** An instance's size multiplier, defaulting to 1 for overlays never resized. */
export function scaleOf(instance) {
  return clampScale(instance?.scale ?? DEFAULT_OVERLAY_SCALE);
}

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
