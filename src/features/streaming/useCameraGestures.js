import {useCallback, useMemo, useRef, useState} from 'react';
import {Animated, PanResponder} from 'react-native';
import {focusAt, setZoom as setNativeZoom} from './StreamingBridge';

// Viewfinder gestures — tap to focus, pinch to zoom.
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

export default function useCameraGestures({
  minZoom = 1,
  maxZoom = 5,
  // Called with the settled factor after a pinch ends, for UI that displays it.
  onZoomSettled,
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

  const onLayout = useCallback(e => {
    const {width, height} = e.nativeEvent.layout;
    layoutRef.current = {width, height};
  }, []);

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

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => enabledRef.current,
        onMoveShouldSetPanResponder: (_, gesture) =>
          enabledRef.current && gesture.numberActiveTouches >= 2,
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
        onPanResponderRelease: evt => {
          const wasPinch = pinchStartDistRef.current != null;
          pinchStartDistRef.current = null;

          if (wasPinch) {
            setZoomState(zoomRef.current);
            onZoomSettledRef.current?.(zoomRef.current);
            return;
          }

          const {width, height} = layoutRef.current;
          if (width <= 0 || height <= 0) return;
          const {locationX, locationY} = evt.nativeEvent;
          const nx = Math.max(0, Math.min(1, locationX / width));
          const ny = Math.max(0, Math.min(1, locationY / height));
          focusAt(nx, ny);
          showReticle(locationX, locationY);
        },
      }),
    [showReticle],
  );

  return {
    panHandlers: responder.panHandlers,
    onLayout,
    zoom,
    applyZoom,
    resetZoom,
    reticle,
    reticleOpacity,
  };
}
