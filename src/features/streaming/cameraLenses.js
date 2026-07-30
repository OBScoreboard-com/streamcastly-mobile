// Turning native camera capabilities into the buttons on the lens rail.
//
// Its own module rather than a helper inside GoLiveScreen so it can be tested:
// the screen imports CameraPreviewView and StreamingBridge, both of which touch
// native modules at import time and cannot be loaded under Jest.
//
// The two platforms describe the same hardware differently:
//   iOS     reports discrete optical stops    -> lenses: [0.5, 1, 2]
//   Android reports a continuous zoom range   -> minZoom / maxZoom
//
// Either way the answer is a short list of factors the operator recognises.
// The fallback is a bare [1] — never the old hardcoded [1, 2], which invented a
// 2x lens on phones that have none and hid the 0.5x and 5x on phones that do.

// Beyond four the rail stops reading as a lens picker and becomes a slider with
// gaps in it. Pinch already covers everything between the stops.
const MAX_STOPS = 4;

// The conventional tele stops worth offering when a range is all we have.
const CANDIDATE_TELE = [2, 3, 5];

export function deriveLensStops(caps) {
  if (!caps) return [1];

  // iOS: real optical switch-over points, already in user-facing units.
  if (Array.isArray(caps.lenses) && caps.lenses.length > 1) {
    return caps.lenses.map(n => Math.round(n * 10) / 10).slice(0, MAX_STOPS);
  }

  // Android: synthesise stops that actually fall inside the reported range.
  const min = typeof caps.minZoom === 'number' ? caps.minZoom : 1;
  const max = typeof caps.maxZoom === 'number' ? caps.maxZoom : 1;
  const stops = [];
  // An ultra-wide shows up as a minimum meaningfully below 1.
  if (min <= 0.6) stops.push(0.5);
  stops.push(1);
  for (const f of CANDIDATE_TELE) {
    if (max >= f) stops.push(f);
  }
  return stops.slice(0, MAX_STOPS);
}

/** "0.5×" / "1×" / "2×". JS number formatting already drops trailing zeros. */
export function formatLens(factor) {
  return `${factor}×`;
}
