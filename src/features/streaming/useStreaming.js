import {useState, useEffect, useRef, useCallback} from 'react';
import {AppState} from 'react-native';
import StreamingBridge, {STREAM_EVENTS} from './StreamingBridge';

export const STREAM_STATUS = {
  IDLE: 'idle',
  CONNECTING: 'connecting',
  LIVE: 'live',
  RECONNECTING: 'reconnecting',
  ERROR: 'error',
};

// Reconnect tuning. Attempts rebuild the whole pipeline (stop → preview →
// stream); a CONNECTED event ends the cycle. After MAX attempts we surface a
// terminal "Failed to connect" the user can retry from.
const MAX_RECONNECT_ATTEMPTS = 6;
const RECONNECT_DELAYS = [1500, 3000, 5000, 8000, 12000, 18000];
const ATTEMPT_WATCHDOG_MS = 10000;
const CONNECTED_NOTICE_MS = 2200;

export default function useStreaming() {
  const [status, setStatus] = useState(STREAM_STATUS.IDLE);
  const [bitrate, setBitrate] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState(null);
  // Terminal go-live failure surfaced for a friendly retry (publish rejected).
  const [fatalError, setFatalError] = useState(null);
  const [thermalThrottle, setThermalThrottle] = useState(false);
  const [targetBitrate, setTargetBitrate] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  // Result of "Save video after streaming": null until a recording finishes,
  // then {success, message} — the live screen turns it into a toast/dialog.
  const [recordingResult, setRecordingResult] = useState(null);
  // Reconnect surface for the UI.
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  // Transient banner after a reconnect resolves: 'connected' | 'failed' | null.
  const [connectionResult, setConnectionResult] = useState(null);

  const timerRef = useRef(null);
  const startTimeRef = useRef(null);

  // ── Reconnect manager state (refs so listeners/timers read latest) ─────────
  const lastArgsRef = useRef(null);          // {rtmpUrl, config} to retry with
  const intentionalStopRef = useRef(false);  // user pressed Stop — suppress reconnect
  const wasLiveRef = useRef(false);          // a CONNECTED has happened this session
  const reconnectingRef = useRef(false);     // a reconnect cycle is in progress
  const attemptRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const watchdogRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const backgroundedRef = useRef(false);     // app currently in the background
  const pausedForBgRef = useRef(false);      // session was stopped because we backgrounded
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Stream health verdict — derived synchronously from status, bitrate, throttle.
  let health = 'good';
  if (status === STREAM_STATUS.RECONNECTING || status === STREAM_STATUS.ERROR) {
    health = 'poor';
  } else if (status === STREAM_STATUS.LIVE && targetBitrate > 0) {
    const ratio = bitrate / targetBitrate;
    if (ratio < 0.7) health = 'poor';
    else if (thermalThrottle || ratio < 0.85) health = 'fair';
  }

  // Reconnect functions live in a ref holder, refreshed each render, so the
  // (once-bound) event listeners and timers always call the latest closures
  // without re-subscribing.
  const R = useRef({});
  R.current.clearTimers = () => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (watchdogRef.current) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  };
  R.current.giveUp = () => {
    R.current.clearTimers();
    reconnectingRef.current = false;
    attemptRef.current = 0;
    setReconnectAttempt(0);
    setStatus(STREAM_STATUS.ERROR);
    setError('Failed to reconnect. Check your connection and tap Retry.');
    setConnectionResult('failed');
  };
  R.current.scheduleNext = () => {
    R.current.clearTimers();
    if (!reconnectingRef.current) return;
    const delay = RECONNECT_DELAYS[Math.min(attemptRef.current, RECONNECT_DELAYS.length - 1)];
    reconnectTimerRef.current = setTimeout(() => R.current.attempt(), delay);
  };
  R.current.attempt = () => {
    R.current.clearTimers();
    if (!lastArgsRef.current || intentionalStopRef.current || backgroundedRef.current) {
      reconnectingRef.current = false;
      return;
    }
    if (attemptRef.current >= MAX_RECONNECT_ATTEMPTS) {
      R.current.giveUp();
      return;
    }
    attemptRef.current += 1;
    reconnectingRef.current = true;
    setReconnectAttempt(attemptRef.current);
    setStatus(STREAM_STATUS.RECONNECTING);
    setError(null);
    setConnectionResult(null);

    const {rtmpUrl, config} = lastArgsRef.current;
    // Rebuild the pipeline from scratch — a backgrounded/dropped session can't
    // be resumed in place. CONNECTED (handled below) ends the cycle.
    (async () => {
      try { await StreamingBridge.stopStream(); } catch {}
      try { await StreamingBridge.startPreview(); } catch {}
      try {
        await StreamingBridge.startStream(rtmpUrl, config);
      } catch {
        R.current.scheduleNext();
      }
    })();

    watchdogRef.current = setTimeout(() => {
      if (reconnectingRef.current) R.current.scheduleNext();
    }, ATTEMPT_WATCHDOG_MS);
  };
  R.current.start = () => {
    if (reconnectingRef.current) return;
    if (!lastArgsRef.current || intentionalStopRef.current || backgroundedRef.current) return;
    attemptRef.current = 0;
    setConnectionResult(null);
    R.current.attempt();
  };
  R.current.cancel = () => {
    R.current.clearTimers();
    reconnectingRef.current = false;
    attemptRef.current = 0;
    setReconnectAttempt(0);
  };

  useEffect(() => {
    const startDurationTimer = () => {
      if (!startTimeRef.current) startTimeRef.current = Date.now();
      if (!timerRef.current) {
        timerRef.current = setInterval(() => {
          setDuration(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }, 1000);
      }
    };
    const stopDurationTimer = () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };

    const subs = [
      StreamingBridge.addEventListener(STREAM_EVENTS.CONNECTED, () => {
        R.current.clearTimers();
        const wasReconnecting = reconnectingRef.current;
        reconnectingRef.current = false;
        attemptRef.current = 0;
        setReconnectAttempt(0);
        wasLiveRef.current = true;
        intentionalStopRef.current = false;
        setStatus(STREAM_STATUS.LIVE);
        setError(null);
        startDurationTimer();
        if (wasReconnecting) {
          setConnectionResult('connected');
          if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
          noticeTimerRef.current = setTimeout(() => setConnectionResult(null), CONNECTED_NOTICE_MS);
        }
      }),
      StreamingBridge.addEventListener(STREAM_EVENTS.DISCONNECTED, () => {
        stopDurationTimer();
        if (intentionalStopRef.current) {
          setStatus(STREAM_STATUS.IDLE);
          return;
        }
        // Stopped because we backgrounded — defer reconnect to foreground.
        if (backgroundedRef.current) {
          pausedForBgRef.current = true;
          return;
        }
        // Unexpected drop while we should be live — reconnect.
        if (wasLiveRef.current && lastArgsRef.current) {
          R.current.start();
        } else if (!reconnectingRef.current) {
          setStatus(STREAM_STATUS.IDLE);
        }
      }),
      StreamingBridge.addEventListener(STREAM_EVENTS.RECONNECTING, () => {
        // Native RTMP-level retry (session still alive). Reflect status; our
        // JS manager only takes over on DISCONNECTED/ERROR/foreground.
        if (statusRef.current !== STREAM_STATUS.RECONNECTING) {
          setStatus(STREAM_STATUS.RECONNECTING);
        }
      }),
      StreamingBridge.addEventListener(STREAM_EVENTS.ERROR, data => {
        setError(data?.message || 'Stream error');
        if (intentionalStopRef.current || backgroundedRef.current) {
          return;
        }
        // Terminal failure (e.g. the server rejected the publish) — surface it
        // for a friendly retry instead of looping the reconnect machinery.
        if (data?.fatal) {
          R.current.cancel();
          stopDurationTimer();
          wasLiveRef.current = false;
          setStatus(STREAM_STATUS.ERROR);
          setFatalError(data?.message || 'The stream was rejected.');
          return;
        }
        if (wasLiveRef.current && lastArgsRef.current) {
          // Treat as a failed attempt — keep the reconnect cycle going.
          if (reconnectingRef.current) R.current.scheduleNext();
          else R.current.start();
        } else {
          stopDurationTimer();
          setStatus(STREAM_STATUS.ERROR);
        }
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
      StreamingBridge.addEventListener(STREAM_EVENTS.RECORDING_SAVED, data => {
        setRecordingResult({
          success: !!data?.success,
          message: data?.message || null,
        });
      }),
    ];

    return () => {
      subs.forEach(s => s.remove());
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (watchdogRef.current) clearTimeout(watchdogRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      stopDurationTimer();
    };
  }, []);

  const startPreview = useCallback(async () => {
    // Retry transient failures (native view still mounting, surface race on
    // screen transitions) so one bad attempt can't strand the screen on a
    // black camera. Native parks the request when the surface is missing, so
    // retries are the fallback, not the primary mechanism.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await StreamingBridge.startPreview();
        return;
      } catch (e) {
        if (attempt === 2) {
          console.warn('startPreview error:', e);
        } else {
          await new Promise(r => setTimeout(r, 400));
        }
      }
    }
  }, []);

  const startStream = useCallback(async (rtmpUrl, config) => {
    try {
      setStatus(STREAM_STATUS.CONNECTING);
      setError(null);
      setFatalError(null);
      setDuration(0);
      setConnectionResult(null);
      setTargetBitrate(config?.bitrate ?? 0);
      // Remember args + reset reconnect bookkeeping for this fresh session.
      lastArgsRef.current = {rtmpUrl, config};
      intentionalStopRef.current = false;
      wasLiveRef.current = false;
      reconnectingRef.current = false;
      attemptRef.current = 0;
      startTimeRef.current = null;
      setReconnectAttempt(0);
      // Honor the "Adaptive | Constant" choice from setup (default adaptive).
      StreamingBridge.setAdaptiveEnabled(config?.adaptive !== false);
      // Arm "Save video after streaming" BEFORE the encoder starts; the
      // recording begins with the first live frame. Always called (with false
      // when off) so a previous session's arm can never leak into this one.
      setRecordingResult(null);
      StreamingBridge.setLocalRecording(!!config?.recordLocally);
      await StreamingBridge.startStream(rtmpUrl, config);
    } catch (e) {
      setStatus(STREAM_STATUS.ERROR);
      setError(e.message);
    }
  }, []);

  const stopStream = useCallback(async () => {
    // User-initiated stop — suppress any reconnect and flip UI to IDLE eagerly.
    intentionalStopRef.current = true;
    wasLiveRef.current = false;
    pausedForBgRef.current = false;
    R.current.cancel();
    setStatus(STREAM_STATUS.IDLE);
    setBitrate(0);
    setDuration(0);
    setThermalThrottle(false);
    setAudioLevel(0);
    setError(null);
    setFatalError(null);
    setConnectionResult(null);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    startTimeRef.current = null;
    try {
      await StreamingBridge.stopStream();
    } catch (e) {
      console.warn('stopStream error:', e);
    }
  }, []);

  // Manual retry after a terminal "Failed to connect".
  const reconnectNow = useCallback(() => {
    intentionalStopRef.current = false;
    setError(null);
    setFatalError(null);
    setConnectionResult(null);
    R.current.start();
  }, []);

  const updateOverlay = useCallback(base64Png => {
    StreamingBridge.updateOverlay(base64Png);
  }, []);

  // App background/foreground: stop the session on background (so iOS doesn't
  // terminate the app for background-camera use), then reconnect on return.
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'background') {
        const active = [
          STREAM_STATUS.CONNECTING,
          STREAM_STATUS.LIVE,
          STREAM_STATUS.RECONNECTING,
        ].includes(statusRef.current);
        if (active && !intentionalStopRef.current) {
          backgroundedRef.current = true;
          pausedForBgRef.current = true;
          R.current.clearTimers();
          reconnectingRef.current = false;
          // Free the camera/encoder; the resulting DISCONNECTED is handled as
          // a background pause (no reconnect until we're foreground again).
          StreamingBridge.stopStream().catch(() => {});
        }
        return;
      }
      if (next === 'active' && backgroundedRef.current) {
        backgroundedRef.current = false;
        if (
          pausedForBgRef.current &&
          wasLiveRef.current &&
          lastArgsRef.current &&
          !intentionalStopRef.current
        ) {
          pausedForBgRef.current = false;
          R.current.start();
        }
      }
    });
    return () => sub.remove();
  }, []);

  return {
    status,
    bitrate,
    duration,
    error,
    fatalError,
    thermalThrottle,
    health,
    audioLevel,
    recordingResult,
    isLive: status === STREAM_STATUS.LIVE,
    reconnectAttempt,
    reconnectMax: MAX_RECONNECT_ATTEMPTS,
    connectionResult,
    startPreview,
    startStream,
    stopStream,
    reconnectNow,
    updateOverlay,
  };
}
