import {useState, useEffect, useRef, useCallback} from 'react';
import StreamingBridge, {STREAM_EVENTS} from '../modules/StreamingBridge';

export const STREAM_STATUS = {
  IDLE: 'idle',
  CONNECTING: 'connecting',
  LIVE: 'live',
  RECONNECTING: 'reconnecting',
  ERROR: 'error',
};

export default function useStreaming() {
  const [status, setStatus] = useState(STREAM_STATUS.IDLE);
  const [bitrate, setBitrate] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState(null);
  const [thermalThrottle, setThermalThrottle] = useState(false);

  const timerRef = useRef(null);
  const startTimeRef = useRef(null);

  useEffect(() => {
    const subs = [
      StreamingBridge.addEventListener(STREAM_EVENTS.CONNECTED, () => {
        setStatus(STREAM_STATUS.LIVE);
        setError(null);
        startTimeRef.current = Date.now();
        timerRef.current = setInterval(() => {
          setDuration(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }, 1000);
      }),
      StreamingBridge.addEventListener(STREAM_EVENTS.DISCONNECTED, () => {
        setStatus(STREAM_STATUS.IDLE);
        clearInterval(timerRef.current);
      }),
      StreamingBridge.addEventListener(STREAM_EVENTS.RECONNECTING, data => {
        setStatus(STREAM_STATUS.RECONNECTING);
      }),
      StreamingBridge.addEventListener(STREAM_EVENTS.ERROR, data => {
        setStatus(STREAM_STATUS.ERROR);
        setError(data?.message || 'Stream error');
        clearInterval(timerRef.current);
      }),
      StreamingBridge.addEventListener(STREAM_EVENTS.BITRATE_UPDATE, data => {
        setBitrate(data?.bps || 0);
      }),
      StreamingBridge.addEventListener(STREAM_EVENTS.THERMAL_THROTTLE, data => {
        setThermalThrottle(data?.throttled || false);
      }),
    ];

    return () => {
      subs.forEach(s => s.remove());
      clearInterval(timerRef.current);
    };
  }, []);

  const startPreview = useCallback(async () => {
    try {
      await StreamingBridge.startPreview();
    } catch (e) {
      console.warn('startPreview error:', e);
    }
  }, []);

  const startStream = useCallback(async (rtmpUrl, config) => {
    try {
      setStatus(STREAM_STATUS.CONNECTING);
      setError(null);
      setDuration(0);
      await StreamingBridge.startStream(rtmpUrl, config);
    } catch (e) {
      setStatus(STREAM_STATUS.ERROR);
      setError(e.message);
    }
  }, []);

  const stopStream = useCallback(async () => {
    // Eagerly flip the UI to IDLE — the native DISCONNECTED event is a safety
    // net but should not be required for the stop button to feel responsive.
    setStatus(STREAM_STATUS.IDLE);
    setBitrate(0);
    setDuration(0);
    setThermalThrottle(false);
    setError(null);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      await StreamingBridge.stopStream();
    } catch (e) {
      console.warn('stopStream error:', e);
    }
  }, []);

  const updateOverlay = useCallback(base64Png => {
    StreamingBridge.updateOverlay(base64Png);
  }, []);

  return {
    status,
    bitrate,
    duration,
    error,
    thermalThrottle,
    isLive: status === STREAM_STATUS.LIVE,
    startPreview,
    startStream,
    stopStream,
    updateOverlay,
  };
}
