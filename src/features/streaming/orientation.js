// Stream orientation — the single source of truth for "is this broadcast
// portrait or landscape", shared by setup, navigation, the overlay canvas, the
// live screen and the native encoders.
//
// THE ORIENTATION *IS* THE VIDEO DIMENSIONS. There is no separate stored flag
// and no migration: a stream is portrait when its encoded height exceeds its
// width. `videoWidth`/`videoHeight` already persist on the template and already
// flow through StreamSetup -> StreamScreen -> StreamingBridge.startStream ->
// the native encoders, so deriving from them keeps one fact in one place. A
// second stored field could disagree with the dimensions actually encoded; this
// cannot.
//
// Rotation is decided BEFORE going live and locked for the whole broadcast —
// the model every mobile broadcaster uses, because the encoder is configured
// once at startStream and RTMP has no way to renegotiate frame size mid-flight.
// A viewer's player would letterbox or crash on a mid-stream aspect change.

export const ORIENTATION = {LANDSCAPE: 'landscape', PORTRAIT: 'portrait'};

// 16:9 and its inverse. Everything that needs a frame aspect asks for it here
// rather than hardcoding 9/16, which is how the overlay canvas ended up
// assuming landscape in the first place.
export const ASPECT = {
  [ORIENTATION.LANDSCAPE]: 16 / 9,
  [ORIENTATION.PORTRAIT]: 9 / 16,
};

/** Orientation implied by an encoded frame size. Square/unknown -> landscape. */
export function orientationOf(width, height) {
  return Number(height) > Number(width) ? ORIENTATION.PORTRAIT : ORIENTATION.LANDSCAPE;
}

export function isPortrait(width, height) {
  return orientationOf(width, height) === ORIENTATION.PORTRAIT;
}

/**
 * Encoded dimensions for a resolution in a given orientation.
 *
 * Resolutions are authored landscape (1280x720). Portrait is the same pixel
 * count transposed (720x1280) — NOT a smaller frame. Keeping the long edge as
 * the "resolution" is what lets the user switch orientation without silently
 * changing quality or bitrate headroom.
 */
export function videoDimensions({width, height}, orientation) {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  return orientation === ORIENTATION.PORTRAIT
    ? {width: short, height: long}
    : {width: long, height: short};
}

/** Aspect ratio (w/h) for a frame in this orientation. */
export function aspectFor(orientation) {
  return ASPECT[orientation] ?? ASPECT[ORIENTATION.LANDSCAPE];
}

/**
 * Frame height for a canvas of `width` in this orientation. The overlay canvas
 * is a full-frame image burned edge-to-edge by native ("fill" mode), so its
 * aspect MUST match the encoded video or the composite stretches.
 */
export function frameHeight(width, orientation) {
  return Math.round(width / aspectFor(orientation));
}

/** react-navigation / react-native-screens per-screen `orientation` option. */
export function screenOrientation(orientation) {
  return orientation === ORIENTATION.PORTRAIT ? 'portrait' : 'landscape';
}

export function orientationLabel(orientation) {
  return orientation === ORIENTATION.PORTRAIT ? 'Portrait' : 'Landscape';
}

/** Copy for the pre-flight confirmation, mirroring what broadcasters expect. */
export function orientationNotice(orientation) {
  return {
    title: `Starting in ${orientationLabel(orientation).toLowerCase()} mode`,
    detail: 'The screen orientation cannot be rotated after the broadcast has begun.',
  };
}

/** Where each orientation is headed, for the setup picker's helper text. */
export const ORIENTATION_META = {
  [ORIENTATION.LANDSCAPE]: {
    label: 'Landscape',
    ratio: '16:9',
    blurb: 'YouTube, Twitch — the standard for match coverage.',
  },
  [ORIENTATION.PORTRAIT]: {
    label: 'Portrait',
    ratio: '9:16',
    blurb: 'TikTok, Shorts, Reels — full-screen on a phone.',
  },
};
