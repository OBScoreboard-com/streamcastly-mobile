import {useCallback, useEffect, useRef} from 'react';

/**
 * useStackCapture — throttled ViewShot capture for the overlay compositor.
 *
 * Generalises the capture pipeline that lived inline in StreamScreen: capture
 * the hidden ViewShot to a base64 PNG, strip the data-URI prefix, and push it
 * to native via updateOverlay. Re-captures only when `hash` changes (identical
 * hash => byte-identical PNG, so we skip the encode/transfer/decode round trip),
 * and never more often than `minIntervalMs`, deferring an in-cooldown change to
 * a trailing-edge timer so the final state always reaches the wire.
 *
 *   const {captureNow} = useStackCapture({
 *     viewShotRef, hash, enabled, updateOverlay,
 *   });
 *
 * `captureNow()` forces an immediate capture (e.g. right after startStream).
 */
export default function useStackCapture({
  viewShotRef,
  hash,
  enabled = true,
  updateOverlay,
  minIntervalMs = 250,
}) {
  const lastHashRef = useRef('');
  const lastAtRef = useRef(0);
  const pendingRef = useRef(null);

  const captureNow = useCallback(() => {
    const node = viewShotRef.current;
    if (!node || !enabled || typeof node.capture !== 'function') return;
    node
      .capture()
      .then(uri => {
        const base64 = uri.replace(/^data:image\/png;base64,/, '');
        updateOverlay(base64);
      })
      .catch(e => console.warn('Overlay capture failed:', e));
  }, [viewShotRef, enabled, updateOverlay]);

  useEffect(() => {
    if (!enabled) return undefined;
    if (hash === lastHashRef.current) return undefined;
    lastHashRef.current = hash;

    const now = Date.now();
    const sinceLast = now - lastAtRef.current;
    if (pendingRef.current) {
      clearTimeout(pendingRef.current);
      pendingRef.current = null;
    }
    if (sinceLast >= minIntervalMs) {
      lastAtRef.current = now;
      captureNow();
    } else {
      pendingRef.current = setTimeout(() => {
        pendingRef.current = null;
        lastAtRef.current = Date.now();
        captureNow();
      }, minIntervalMs - sinceLast);
    }
    return () => {
      if (pendingRef.current) {
        clearTimeout(pendingRef.current);
        pendingRef.current = null;
      }
    };
  }, [hash, enabled, minIntervalMs, captureNow]);

  return {captureNow};
}
