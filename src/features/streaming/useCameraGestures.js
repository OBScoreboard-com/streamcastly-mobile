import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Animated, PanResponder} from 'react-native';
import {focusAt, setZoom as setNativeZoom} from './StreamingBridge';

// Viewfinder gestures — tap to focus, DOUBLE tap to flip, pinch to zoom, swipe
// left for overlays.
//
// Extracted from StreamScreen so the Go Live viewfinder gets the same handling
// rather than a second, subtly different implementation. Both screens are
// full-bleed camera surfaces; the gestures are the same gestures.
//
// THE BUG THIS EXTRACTION FIXES
//
// StreamScreen built its responder with
//
//     useRef(PanResponder.create({ ...reads previewLayout... })).current
//
// `useRef` keeps the value from the FIRST render, so the handlers closed over
// the initial `previewLayout` of {width: 0, height: 0} forever. The tap branch
// is guarded by `previewLayout.width > 0`, which therefore never passed — tap
// to focus silently did nothing for the whole life of the screen, on both
// platforms, with no error to notice.
//
// Layout now lives in a ref that the handlers read at gesture time, so there is
// no captured value to go stale. Same reason zoom is tracked in a ref: the
// responder must read the CURRENT zoom when a pinch begins, not the zoom that
// happened to be set when it was created.

// A drag has to travel this far, and be this much more horizontal than
// vertical, before it counts as a swipe rather than a tap-to-focus that
// wandered. Both numbers are deliberately generous: a miss costs the operator a
// focus pull they did not ask for, mid-broadcast.
const SWIPE_MIN_DX = 56;
const SWIPE_H_RATIO = 1.5;

// How long a single tap waits to see whether a second one is coming.
//
// This IS a delay on tap-to-focus, and it is the right trade. The alternative —
// focus immediately and flip on the second tap — pulls focus and paints a
// reticle before every single flip, on a camera that is about to be swapped out
// anyway. 220ms is under the ~250ms most people read as "instant", and the
// reticle's own animation runs for 700ms after it, so nothing feels held up.
// Screens that pass no `onDoubleTap` skip the wait entirely.
const DOUBLE_TAP_MS = 220;

/**
 * Does this drag read as a deliberate leftward swipe?
 *
 * Exported so the rule can be tested without a renderer — everything else in
 * this hook needs a mounted component and a real PanResponder.
 */
export function isSwipeLeft({dx = 0, dy = 0} = {}) {
  return dx <= -SWIPE_MIN_DX && Math.abs(dx) > Math.abs(dy) * SWIPE_H_RATIO;
}

export default function useCameraGestures({
  minZoom = 1,
  maxZoom = 5,
  // The preview's RECT within the gesture surface, when the two are not the
  // same thing. Go Live confines the feed to the broadcast frame's box while
  // the touch surface stays the whole screen, so a tap has to be normalised
  // against the box or every focus point lands somewhere the camera is not.
  // Omitted (the live screen, the standalone preview) means "the feed fills
  // the surface", and the measured layout is used as before.
  previewRect = null,
  // Called with the settled factor after a pinch ends, for UI that displays it.
  onZoomSettled,
  // Swipe left across the viewfinder. Both camera screens use it to open their
  // overlay picker: the viewfinder is the biggest target on either screen, and
  // reaching a corner button one-handed while holding a phone at eye level is
  // the awkward part of operating this app.
  onSwipeLeft,
  // Double tap anywhere on the viewfinder — every camera app on the phone flips
  // this way, so it costs nothing to learn and saves reaching the rail.
  onDoubleTap,
  enabled = true,
} = {}) {
  const layoutRef = useRef({width: 0, height: 0});
  const zoomRef = useRef(1);
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(1);

  const [zoom, setZoomState] = useState(1);
  const [reticle, setReticle] = useState(null);
  const reticleOpacity = useRef(new Animated.Value(0)).current;

  // Bounds change when the camera capabilities resolve, so the responder reads
  // them from a ref too rather than baking in the initial defaults.
  const boundsRef = useRef({minZoom, maxZoom});
  boundsRef.current = {minZoom, maxZoom};

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const onZoomSettledRef = useRef(onZoomSettled);
  onZoomSettledRef.current = onZoomSettled;

  const onSwipeLeftRef = useRef(onSwipeLeft);
  onSwipeLeftRef.current = onSwipeLeft;

  const onDoubleTapRef = useRef(onDoubleTap);
  onDoubleTapRef.current = onDoubleTap;

  const lastTapRef = useRef(0);
  const tapTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(tapTimerRef.current), []);

  const onLayout = useCallback(e => {
    const {width, height} = e.nativeEvent.layout;
    layoutRef.current = {width, height};
  }, []);

  // Read at gesture time, never captured — same rule as the layout above.
  const rectRef = useRef(previewRect);
  rectRef.current = previewRect;

  // Jump straight to a factor (the lens buttons on the rail).
  const applyZoom = useCallback(factor => {
    const {minZoom: lo, maxZoom: hi} = boundsRef.current;
    const next = Math.max(lo, Math.min(hi, factor));
    zoomRef.current = next;
    setZoomState(next);
    setNativeZoom(next);
    return next;
  }, []);

  // Reset on camera flip: the front camera has its own lens set, so carrying a
  // 5x factor across the switch would land somewhere meaningless.
  const resetZoom = useCallback(() => {
    zoomRef.current = 1;
    setZoomState(1);
    setNativeZoom(1);
  }, []);

  const showReticle = useCallback(
    (x, y) => {
      setReticle({x, y});
      reticleOpacity.setValue(1);
      Animated.timing(reticleOpacity, {
        toValue: 0,
        duration: 700,
        delay: 400,
        useNativeDriver: true,
      }).start(({finished}) => {
        if (finished) setReticle(null);
      });
    },
    [reticleOpacity],
  );

  // Tap to focus. Driven by a <Pressable> in the screen rather than by the
  // responder's release, because the responder must NOT claim the first touch
  // any more — see the note on the responder below.
  const runFocus = useCallback(
    (locationX, locationY) => {
      // The rect the FEED occupies, which is the surface unless a host says
      // otherwise. The reticle is still drawn in surface coordinates — it marks
      // where the finger went, and that is what the operator is looking at.
      const rect = rectRef.current;
      const width = rect?.width || layoutRef.current.width;
      const height = rect?.height || layoutRef.current.height;
      const left = rect?.left || 0;
      const top = rect?.top || 0;
      if (width <= 0 || height <= 0) return;
      focusAt(
        Math.max(0, Math.min(1, (locationX - left) / width)),
        Math.max(0, Math.min(1, (locationY - top) / height)),
      );
      showReticle(locationX, locationY);
    },
    [showReticle],
  );

  const focusAtEvent = useCallback(
    evt => {
      if (!enabledRef.current) return;
      // Read the coordinates NOW rather than inside the timer. They come off the
      // native event, and holding the event across a timeout is the kind of
      // thing that works until the day RN pools them again.
      const {locationX, locationY} = evt.nativeEvent;

      if (!onDoubleTapRef.current) {
        runFocus(locationX, locationY);
        return;
      }

      const now = Date.now();
      if (now - lastTapRef.current < DOUBLE_TAP_MS) {
        // Second tap: cancel the focus the first one scheduled and flip instead.
        lastTapRef.current = 0;
        clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
        onDoubleTapRef.current();
        return;
      }

      lastTapRef.current = now;
      tapTimerRef.current = setTimeout(
        () => runFocus(locationX, locationY),
        DOUBLE_TAP_MS,
      );
    },
    [runFocus],
  );

  const responder = useMemo(
    () =>
      PanResponder.create({
        // NEVER claims on touch START. A responder that grabs the first touch
        // grabs every horizontal drag with it, and the Go Live viewfinder now
        // lives inside a paging ScrollView that needs exactly those drags. So
        // this one only takes over once a touch has PROVED itself — two fingers
        // (a pinch), or a horizontal travel past the swipe threshold on a
        // screen that asked for swipes. Everything else falls through to the
        // pager and to the Pressable that handles tap-to-focus.
        onStartShouldSetPanResponder: () => false,
        // CAPTURE, not the bubble phase: by the time a finger is moving, the
        // Pressable underneath (or the ScrollView above) is already the
        // responder, and only a capturing ancestor can take it back.
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          enabledRef.current &&
          (gesture.numberActiveTouches >= 2 ||
            (!!onSwipeLeftRef.current && isSwipeLeft(gesture))),
        onPanResponderGrant: () => {
          pinchStartDistRef.current = null;
        },
        onPanResponderMove: evt => {
          const touches = evt.nativeEvent.touches;
          if (touches.length !== 2) return;
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (pinchStartDistRef.current == null) {
            pinchStartDistRef.current = dist;
            pinchStartZoomRef.current = zoomRef.current;
            return;
          }
          const {minZoom: lo, maxZoom: hi} = boundsRef.current;
          const ratio = dist / pinchStartDistRef.current;
          const next = Math.max(lo, Math.min(hi, pinchStartZoomRef.current * ratio));
          zoomRef.current = next;
          // Driven straight to native during the pinch — routing it through
          // React state first would drop frames on the preview.
          setNativeZoom(next);
        },
        onPanResponderRelease: (evt, gesture) => {
          const wasPinch = pinchStartDistRef.current != null;
          pinchStartDistRef.current = null;

          if (wasPinch) {
            setZoomState(zoomRef.current);
            onZoomSettledRef.current?.(zoomRef.current);
            return;
          }

          // The responder only ever holds a pinch or a swipe now, so there is
          // no tap case left to fall through to here.
          if (onSwipeLeftRef.current && isSwipeLeft(gesture)) onSwipeLeftRef.current();
        },
      }),
    // Nothing in here closes over render state — every input is read from a
    // ref at gesture time, which is the whole point of this hook (see header).
    [],
  );

  return {
    panHandlers: responder.panHandlers,
    onLayout,
    focusAtEvent,
    zoom,
    applyZoom,
    resetZoom,
    reticle,
    reticleOpacity,
  };
}
