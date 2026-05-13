import {useState, useEffect, useRef, useCallback} from 'react';
import {AppState} from 'react-native';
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
  const [targetBitrate, setTargetBitrate] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);

  const timerRef = useRef(null);
  const startTimeRef = useRef(null);

  // Stream health verdict — derived synchronously from status, bitrate, throttle.
  // 'good' (>= 85% of target, no throttle), 'fair' (throttled or 70–85%),
  // 'poor' (reconnecting, errored, or <70% sustained). Caller can display
  // a colored badge.
  let health = 'good';
  if (status === STREAM_STATUS.RECONNECTING || status === STREAM_STATUS.ERROR) {
    health = 'poor';
  } else if (status === STREAM_STATUS.LIVE && targetBitrate > 0) {
    const ratio = bitrate / targetBitrate;
    if (ratio < 0.7) health = 'poor';
    else if (thermalThrottle || ratio < 0.85) health = 'fair';
  }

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
      StreamingBridge.addEventListener(STREAM_EVENTS.AUDIO_LEVEL, data => {
        const lvl = Number(data?.level) || 0;
        setAudioLevel(Math.max(0, Math.min(1, lvl)));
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
      setTargetBitrate(config?.bitrate ?? 0);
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
    setAudioLevel(0);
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

  // FR-ST-10: tear down the stream cleanly when the app backgrounds — but
  // with a grace period so brief interruptions (incoming call, notification
  // panel, control center) don't kill an ongoing broadcast.
  //
  // Reading status via ref so the listener doesn't need to be re-bound each
  // status change. We only act on `background` (full move-away) — `inactive`
  // fires for transient things like incoming calls and control center.
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const backgroundGraceTimerRef = useRef(null);
  const BACKGROUND_GRACE_MS = 12_000;

  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      // Coming back to foreground — cancel any pending teardown.
      if (next === 'active' && backgroundGraceTimerRef.current) {
        clearTimeout(backgroundGraceTimerRef.current);
        backgroundGraceTimerRef.current = null;
        return;
      }
      if (next !== 'background') return;
      const active = [
        STREAM_STATUS.CONNECTING,
        STREAM_STATUS.LIVE,
        STREAM_STATUS.RECONNECTING,
      ].includes(statusRef.current);
      if (!active) return;
      // Schedule teardown after the grace window. If user returns before
      // it fires, the 'active' branch above clears it.
      if (backgroundGraceTimerRef.current) {
        clearTimeout(backgroundGraceTimerRef.current);
      }
      backgroundGraceTimerRef.current = setTimeout(() => {
        backgroundGraceTimerRef.current = null;
        // Re-check status — the user might have stopped manually in the meantime.
        const stillActive = [
          STREAM_STATUS.CONNECTING,
          STREAM_STATUS.LIVE,
          STREAM_STATUS.RECONNECTING,
        ].includes(statusRef.current);
        if (stillActive) stopStream();
      }, BACKGROUND_GRACE_MS);
    });
    return () => {
      sub.remove();
      if (backgroundGraceTimerRef.current) {
        clearTimeout(backgroundGraceTimerRef.current);
        backgroundGraceTimerRef.current = null;
      }
    };
  }, [stopStream]);

  return {
    status,
    bitrate,
    duration,
    error,
    thermalThrottle,
    health,
    audioLevel,
    isLive: status === STREAM_STATUS.LIVE,
    startPreview,
    startStream,
    stopStream,
    updateOverlay,
  };
}
