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

// How close a layer's centre must be to the frame's middle (as a fraction of
// that axis) before it snaps. Each axis is independent: a board can lock to
// the vertical midline, the horizontal one, or both (dead centre).
export const CENTER_SNAP = 0.035;

/** True when `position` is a dragged {x, y} rather than a named anchor. */
export function isFreePosition(position) {
  return !!position && typeof position === 'object' && typeof position.x === 'number';
}

/** The anchor name for an instance, or null once it has been freely placed. */
export function anchorOf(position) {
  return typeof position === 'string' ? position : null;
}

/**
 * Clamp a dragged position so a layer stays inside the broadcast frame.
 *
 * `size` is the layer's own {w, h} as FRACTIONS of the frame, and passing it is
 * what makes this a real containment rather than a corner check: without it,
 * only the top-left is bounded, so a graphic could be dragged until all but its
 * first pixel hung outside the picture — which is what a viewer would get. With
 * it, the far edge is what stops, so the whole graphic stays visible.
 *
 * A layer WIDER OR TALLER THAN THE FRAME (a full-bleed board is exactly frame
 * width) inverts the range: there is no position that fits, so the bounds become
 * [frame - size, 0] — it may be panned between covering one edge and the other,
 * and never dragged so far that a gap opens. Computing lo/hi with min/max rather
 * than assuming lo=0 is what keeps that case from clamping to an empty range.
 *
 * Without `size` it falls back to bounding the corner to the frame. That path is
 * for stored data being read back (the compositor does not measure), and it is
 * deliberately no longer the old -0.25: nothing should load already hanging off.
 */
export function clampFreePosition({x, y}, size) {
  const span = (v, extent) => {
    const lo = Math.min(0, 1 - extent);
    const hi = Math.max(0, 1 - extent);
    return Math.min(hi, Math.max(lo, v));
  };
  if (!size || !Number.isFinite(size.w) || !Number.isFinite(size.h)) {
    return {x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y))};
  }
  return {x: span(x, size.w), y: span(y, size.h)};
}

/**
 * Pull a free position onto the frame's middle when it is close enough.
 *
 * `size` is the layer's {w, h} as fractions of the frame — the CENTRE of the
 * graphic is what snaps, not its corner, so a wide board and a small bug both
 * lock to the same line. Axes are independent: near the vertical midline snaps
 * X only, near the horizontal midline snaps Y only, near both is dead centre.
 *
 * Returns the input unchanged when there is no size to centre, so callers can
 * run this unconditionally.
 */
export function snapToCenter(position, size) {
  if (!position || !size) return position;
  const {w, h} = size;
  if (!Number.isFinite(w) || !Number.isFinite(h)) return position;
  let {x, y} = position;
  if (Math.abs(x + w / 2 - 0.5) <= CENTER_SNAP) x = 0.5 - w / 2;
  if (Math.abs(y + h / 2 - 0.5) <= CENTER_SNAP) y = 0.5 - h / 2;
  return {x, y};
}

/**
 * `max` is an OPTIONAL tighter ceiling than MAX_OVERLAY_SCALE — the placement
 * editor passes the layer's own fit (see `fitScale`) so a pinch stops when the
 * graphic fills the frame rather than at a flat 200%. It is itself clamped into
 * the usable range, so a caller can never hand this a ceiling below the floor.
 */
export function clampScale(scale, max = MAX_OVERLAY_SCALE) {
  // null / undefined / '' must fall back to full size, NOT clamp to the minimum
  // — `Number(null)` is 0, which is finite, so this guard has to come first.
  // Saved data predating per-instance scale carries exactly those values.
  if (scale == null || scale === '') return DEFAULT_OVERLAY_SCALE;
  const n = Number(scale);
  if (!Number.isFinite(n)) return DEFAULT_OVERLAY_SCALE;
  const hi = Number.isFinite(Number(max))
    ? Math.min(MAX_OVERLAY_SCALE, Math.max(MIN_OVERLAY_SCALE, Number(max)))
    : MAX_OVERLAY_SCALE;
  return Math.min(hi, Math.max(MIN_OVERLAY_SCALE, n));
}

/**
 * THE LARGEST SCALE AT WHICH A LAYER STILL FITS INSIDE THE BROADCAST FRAME.
 *
 * The pinch used to run to MAX_OVERLAY_SCALE whatever the art already measured,
 * so a half-frame scoreboard at 200% was one-and-a-half frames wide. The
 * position clamp had nothing left to do about it either — a layer wider than
 * the frame is `clampFreePosition`'s "cover one edge or the other" case, which
 * is the right rule for a full-bleed card and the wrong outcome for a board the
 * operator has just grown: it simply hung out of the picture the viewer gets.
 * Growth stops at the frame now, so the whole graphic is always on air.
 *
 *   width/height  the layer's measured size on screen, AT `scale`
 *   scale         the scale that measurement was taken at. The natural size is
 *                 recovered from the pair, so the answer is the same whichever
 *                 scale it is computed from — which is what lets the inspector
 *                 read it off a stale layout without being wrong.
 *   pad           the inset an anchored layer is laid out inside
 *                 (OverlayStackCanvas#framePadding). 0 for a dragged layer,
 *                 which is clamped to the frame edge itself.
 *
 * NEVER BELOW 100%, and never below the scale it is handed: an art authored as
 * wide as the frame must still sit at its own size, layout rounding must not
 * shave a percent off it, and a stack saved oversized must not shrink under the
 * finger the moment it is touched.
 */
export function fitScale({width, height, scale = 1, frameW, frameH, pad = 0}) {
  const s = clampScale(scale);
  if (!(frameW > 0) || !(frameH > 0) || !(width > 0) || !(height > 0)) {
    return MAX_OVERLAY_SCALE;
  }
  const fit = Math.min(
    (frameW - 2 * pad) / (width / s),
    (frameH - 2 * pad) / (height / s),
  );
  return Math.min(MAX_OVERLAY_SCALE, Math.max(DEFAULT_OVERLAY_SCALE, s, fit));
}

/** An instance's size multiplier, defaulting to 1 for overlays never resized. */
export function scaleOf(instance) {
  return clampScale(instance?.scale ?? DEFAULT_OVERLAY_SCALE);
}

// ── Placement is PER ORIENTATION ────────────────────────────────────────────
//
// A position is a FRACTION of the broadcast frame, and the frame is 16:9 or
// 9:16 depending on how the phone is held. The same pair of numbers therefore
// means two different places: a board sitting neatly in the lower third of a
// portrait frame lands mid-picture in a landscape one, on top of whatever else
// is there, and a width fraction that was a third of a 9:16 frame is a third of
// something 3.2x wider. Arranging a stack in portrait and turning the phone
// used to produce exactly that — every layer moved and resized at once.
//
// So an instance carries a placement PER ORIENTATION, in `placements`:
//
//   {landscape: {position, scale}, portrait: {position, scale}}
//
// and the two are independent: arranging the landscape frame cannot disturb the
// portrait one, which is the whole point. An orientation that has never been
// arranged shows the catalog's own default — a fresh, sensible layout for that
// shape — rather than the other orientation's numbers reinterpreted.
//
// Instances saved BEFORE this existed carry a top-level `position`/`scale` and
// no `placements` at all. That one arrangement is honoured in both
// orientations, because it is the only one they have; the moment either is
// arranged, `placements` appears and the other falls back to its default.

export const PLACEMENT_KEYS = ['landscape', 'portrait'];

export function placementKey(orientation) {
  return orientation === 'portrait' ? 'portrait' : 'landscape';
}

/**
 * The {position, scale} a layer is drawn with in one orientation.
 *
 * `item` supplies the fallback (its `defaultPosition`); pass it wherever it is
 * to hand, which is everywhere a layer is actually rendered.
 */
export function placementOf(instance, orientation, item) {
  const own = instance?.placements?.[placementKey(orientation)];
  if (own) return {position: own.position, scale: clampScale(own.scale)};
  // Never arranged in ANY orientation: the instance's own top-level values,
  // which for anything created since `createOverlayInstance` are the catalog
  // default, and for a legacy row are its one saved arrangement.
  if (!instance?.placements) {
    return {position: instance?.position, scale: scaleOf(instance)};
  }
  // Arranged in the OTHER orientation only. Starting from the catalog default
  // is deliberate: the other orientation's fractions describe a differently
  // shaped frame, so copying them over is the mess this whole thing fixes.
  return {
    position: item?.defaultPosition ?? instance?.position,
    scale: DEFAULT_OVERLAY_SCALE,
  };
}

/**
 * The patch that stores a COMPLETE placement for one orientation, leaving the
 * other exactly as it was.
 *
 * `next` must carry both keys — resolve with `placementOf` and spread your
 * change over it — because this writes the slot wholesale rather than merging
 * into whatever happened to be there.
 */
export function placementPatch(instance, orientation, next) {
  const key = placementKey(orientation);
  return {
    placements: {
      ...(instance?.placements || {}),
      [key]: {position: next?.position, scale: clampScale(next?.scale)},
    },
  };
}

/**
 * Turn a finished drag-and-pinch into the {position, scale} the compositor
 * reads. Pure, and separated from the gesture for exactly that reason: this is
 * where a WYSIWYG placement editor is right or wrong, and a sign error here
 * would only show up as a graphic in the wrong place on a live broadcast.
 *
 *   origin      the layer's top-left inside the frame, in px, BEFORE the gesture
 *   size        its measured width/height, in px, before the gesture
 *   dx, dy      how far the finger (or the two fingers' centroid) travelled
 *   startScale  the instance's scale when the gesture began
 *   ratio       the pinch's magnification (1 = no pinch)
 *   maxScale    the layer's own ceiling (`fitScale`), so the commit cannot
 *               store a size the gesture already refused to draw
 *   frameW/H    the frame the fractions are expressed against
 *
 * The CENTRE is what stays put under a pinch, because that is what React
 * Native's `scale` transform does — it scales a view about its middle. So the
 * centre is tracked through the gesture and converted back to a top-left at the
 * end, which is the corner `isFreePosition` stores.
 */
export function commitPlacement({
  origin,
  size,
  dx = 0,
  dy = 0,
  startScale = 1,
  ratio = 1,
  maxScale = MAX_OVERLAY_SCALE,
  frameW,
  frameH,
}) {
  const scale = clampScale(startScale * ratio, maxScale);
  // The ratio the art ACTUALLY grew by, which is not the raw pinch once the
  // scale has hit its limit. Using the raw one would drift the centre.
  const eff = startScale ? scale / startScale : 1;
  const cx = origin.x + size.width / 2 + dx;
  const cy = origin.y + size.height / 2 + dy;
  const w = size.width * eff;
  const h = size.height * eff;
  const sizeFrac = {w: w / frameW, h: h / frameH};
  return {
    scale,
    // Clamped against the layer's own POST-PINCH size, so growing a graphic near
    // an edge pushes it back in rather than pushing it out of the picture.
    // Snapped to the frame's middle on either axis when close enough, so lining
    // a graphic up dead-centre is a release, not a pixel chase.
    position: clampFreePosition(
      snapToCenter(
        {x: (cx - w / 2) / frameW, y: (cy - h / 2) / frameH},
        sizeFrac,
      ),
      sizeFrac,
    ),
  };
}

/**
 * The patch for a layer RESIZED BY THE STEPPER rather than by a pinch.
 *
 * The −/+ buttons used to write `scale` and nothing else, which is only safe
 * for an ANCHORED layer: the compositor flex-aligns those, so a bigger one
 * re-hugs the same frame edge. A layer that has been dragged is stored as its
 * TOP-LEFT corner, and the art grows right and down from there — so "+" walked
 * a board that was already near an edge straight out of the broadcast, one tap
 * at a time. `fitScale` does not catch it: that caps the SIZE against the frame,
 * and a graphic small enough to fit can still be positioned so that it doesn't.
 *
 * So a resize is treated as the pinch treats it — the layer grows about its
 * CENTRE and the new corner is clamped against its new size — through the same
 * `commitPlacement`, which is where that maths is tested. Growing about the
 * centre is also what the button should do on its own merits: keeping the
 * top-left pinned makes a graphic appear to walk down-right as it grows.
 *
 *   placement the layer's CURRENT {position, scale} in the orientation being
 *             edited — resolve it with `placementOf`, never off the instance
 *   delta     the step, signed
 *   cap       the ceiling from `fitScale`
 *   size      the layer's MEASURED size in px, at its current scale
 *   frameW/H  the broadcast frame on screen
 *
 * Returns a patch — `{scale}` alone when the layer is anchored or nothing has
 * been measured yet, `{scale, position}` when it has coordinates to correct —
 * or null when the scale is already at its limit and there is nothing to write.
 */
export function stepPlacement({placement, delta = 0, cap = MAX_OVERLAY_SCALE, size, frameW, frameH}) {
  const from = scaleOf(placement);
  const scale = clampScale(from + delta, cap);
  if (scale === from) return null;
  // An anchored layer has no stored coordinates to fix, and inventing some
  // would cost it the edge-hugging that is the whole point of an anchor. A
  // layer laid out by its catalog `layout` does have them, and the pinch
  // already converts those to a free position, so a resize may too.
  const at = isFreePosition(placement?.position) ? placement.position : null;
  if (!at || !size?.width || !size?.height || !frameW || !frameH) return {scale};
  return {
    ...commitPlacement({
      origin: {x: at.x * frameW, y: at.y * frameH},
      size,
      startScale: from,
      ratio: scale / from,
      maxScale: cap,
      frameW,
      frameH,
    }),
    // The step is the authority on the number itself; `commitPlacement` derives
    // it from a ratio, and float division does not always land back on it.
    scale,
  };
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
