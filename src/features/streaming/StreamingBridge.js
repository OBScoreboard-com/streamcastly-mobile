import {NativeModules, NativeEventEmitter} from 'react-native';

const {StreamingModule} = NativeModules;

if (!StreamingModule) {
  console.warn(
    'StreamingModule native module not found. Ensure native build is up to date.',
  );
}

const emitter = StreamingModule
  ? new NativeEventEmitter(StreamingModule)
  : null;

export const STREAM_EVENTS = {
  CONNECTED: 'onStreamConnected',
  DISCONNECTED: 'onStreamDisconnected',
  RECONNECTING: 'onStreamReconnecting',
  ERROR: 'onStreamError',
  BITRATE_UPDATE: 'onBitrateUpdate',
  THERMAL_THROTTLE: 'onThermalThrottle',
  AUDIO_LEVEL: 'onAudioLevel',
  RECORDING_SAVED: 'onRecordingSaved',
  DEVICE_ORIENTATION: 'onDeviceOrientation',
};

/**
 * Start the RTMP stream.
 * @param {string} rtmpUrl - Full RTMP destination (already includes any stream key)
 * @param {object} config - {width, height, fps, bitrate, audioSampleRate, audioBitrate}
 */
export function startPreview() {
  if (!StreamingModule) return Promise.reject(new Error('Native module missing'));
  return StreamingModule.startPreview();
}

export function startStream(rtmpUrl, config = {}) {
  if (!StreamingModule) return Promise.reject(new Error('Native module missing'));
  const {
    width = 1280,
    height = 720,
    fps = 30,
    bitrate = 2500000,
    audioSampleRate = 44100,
    audioBitrate = 128000,
    secondaryUrls = [],
  } = config;
  // Accept either a single URL or an array — first becomes primary, rest are
  // simulcast secondaries added after the primary connects.
  const primary = Array.isArray(rtmpUrl) ? rtmpUrl[0] : rtmpUrl;
  const extra = Array.isArray(rtmpUrl) ? rtmpUrl.slice(1) : secondaryUrls;
  return StreamingModule.startStream(
    primary,
    width,
    height,
    fps,
    bitrate,
    audioSampleRate,
    audioBitrate,
  ).then(async () => {
    // Fire-and-forget secondaries. They may fail without taking down the
    // primary — that's by design. Each one creates its own encoder thread.
    for (const url of extra) {
      try {
        if (StreamingModule.addSecondaryDestination) {
          await StreamingModule.addSecondaryDestination(url);
        }
      } catch (e) {
        console.warn('Simulcast destination failed:', url, e?.message);
      }
    }
  });
}

export function addSecondaryDestination(rtmpUrl) {
  if (!StreamingModule || !StreamingModule.addSecondaryDestination) {
    return Promise.reject(new Error('Simulcast not supported on this platform'));
  }
  return StreamingModule.addSecondaryDestination(rtmpUrl);
}

export function stopStream() {
  if (!StreamingModule) return Promise.reject(new Error('Native module missing'));
  return StreamingModule.stopStream();
}

/**
 * Push an updated scoreboard overlay to the native compositing pipeline.
 * @param {string} base64Png - Base64-encoded PNG of the scoreboard
 */
export function updateOverlay(base64Png) {
  if (!StreamingModule) return;
  StreamingModule.updateOverlay(base64Png);
}

export function setOverlayVisible(visible) {
  if (!StreamingModule) return;
  StreamingModule.setOverlayVisible(visible);
}

// Toggle the native adaptive-bitrate ladder. No-op on platforms/binaries that
// don't expose it (degrades to always-adaptive).
export function setAdaptiveEnabled(enabled) {
  if (!StreamingModule || !StreamingModule.setAdaptiveEnabled) return;
  StreamingModule.setAdaptiveEnabled(!!enabled);
}

// Mute/unmute the mic on the live stream. No-op on older binaries.
export function setMuted(value) {
  if (!StreamingModule || !StreamingModule.setMuted) return;
  StreamingModule.setMuted(!!value);
}

// Arm/disarm "Save video after streaming". Call before startStream; the
// recording starts with the first live frame, stops with the stream, and the
// file lands in the photo library / gallery (emits onRecordingSaved).
export function setLocalRecording(enabled) {
  if (!StreamingModule || !StreamingModule.setLocalRecording) return;
  StreamingModule.setLocalRecording(!!enabled);
}

// Toggle the back-camera torch ("flash"). No-op on older binaries.
export function setTorch(on) {
  if (!StreamingModule || !StreamingModule.setTorch) return;
  StreamingModule.setTorch(!!on);
}

/**
 * Tell native compositing where on the frame to draw the overlay PNG.
 * Anchor is one of the 6-point values used by the JS overlayPosition helper:
 *   top-left | top-center | top-right | bottom-left | bottom-center | bottom-right
 *
 * Safe to call before or during a stream. If the native module hasn't been
 * updated yet (e.g. older binary loaded), the call is a no-op.
 */
export function setOverlayPosition(anchor) {
  if (!StreamingModule || !StreamingModule.setOverlayPosition) return;
  StreamingModule.setOverlayPosition(anchor);
}

// Camera controls
export function switchCamera() {
  if (!StreamingModule) return Promise.reject(new Error('Native module missing'));
  return StreamingModule.switchCamera();
}

export function focusAt(x, y) {
  if (!StreamingModule) return;
  // (x, y) are normalized 0..1 device-coordinates (top-left origin).
  StreamingModule.focusAt(x, y);
}

export function setZoom(factor) {
  if (!StreamingModule) return;
  StreamingModule.setZoom(factor);
}

// ── Camera Pro (manual controls) ──
// All best-effort: no-ops on binaries or hardware without the control.
// getCameraCapabilities reports supportsExposure / supportsFocusLock /
// supportsWhiteBalance so the UI only renders what will actually work.

// Exposure compensation, normalised -1..1 (0 = auto/neutral). Mapped onto the
// device's own EV-bias range natively.
export function setExposureCompensation(value) {
  if (!StreamingModule || !StreamingModule.setExposureCompensation) return;
  StreamingModule.setExposureCompensation(value);
}

// 'auto' (continuous AF) | 'locked' (hold focus where it is).
export function setFocusMode(mode) {
  if (!StreamingModule || !StreamingModule.setFocusMode) return;
  StreamingModule.setFocusMode(mode);
}

// 'auto' | 'tungsten' | 'fluorescent' | 'daylight' | 'cloudy'.
export function setWhiteBalance(mode) {
  if (!StreamingModule || !StreamingModule.setWhiteBalance) return;
  StreamingModule.setWhiteBalance(mode);
}

/**
 * What this device's camera can actually do.
 *
 * Returns `{minZoom, maxZoom, lenses: number[], hasTorch, hasFrontCamera}`,
 * where `lenses` are the zoom factors at which the hardware switches optical
 * elements (e.g. [0.5, 1, 2] on a dual-wide phone). The viewfinder renders one
 * button per entry instead of the hardcoded 1x/2x pair, which was wrong on
 * every phone with an ultrawide or a 5x tele.
 *
 * Resolves to null on binaries that predate the call, so callers must have a
 * fallback rather than assuming a shape.
 */
/**
 * Is the system auto-rotate lock on? `true` | `false` | `null` (unknown).
 *
 * THREE ANSWERS, NOT TWO, and the third one matters. Android reads the real
 * setting flag. iOS has no public API for the Control Centre rotation lock, so
 * it resolves null — a caller that treats null as `false` will tell someone
 * with the lock ON that it is off, and one that treats it as `true` will tell
 * everyone on iOS to go change a setting they may never have touched.
 *
 * Nothing in the app DEPENDS on this: the orientation sensing reads the
 * accelerometer directly and works through the lock on both platforms. It is
 * here purely so the viewfinder can explain the lock to someone who turned
 * their phone and expected the screen to turn with it.
 */
export function isRotationLocked() {
  if (!StreamingModule || !StreamingModule.isRotationLocked) {
    return Promise.resolve(null);
  }
  return StreamingModule.isRotationLocked().catch(() => null);
}

export function getCameraCapabilities() {
  if (!StreamingModule || !StreamingModule.getCameraCapabilities) {
    return Promise.resolve(null);
  }
  return StreamingModule.getCameraCapabilities().catch(() => null);
}

/**
 * Battery, thermal state and free disk — the pre-flight signals that have
 * nothing to do with the network. `{batteryLevel: 0..1, batteryCharging: bool,
 * thermalState: 'nominal'|'fair'|'serious'|'critical', freeDiskBytes}`.
 * Null on older binaries.
 */
export function getDeviceStatus() {
  if (!StreamingModule || !StreamingModule.getDeviceStatus) {
    return Promise.resolve(null);
  }
  return StreamingModule.getDeviceStatus().catch(() => null);
}

/**
 * Lock the app to 'portrait' | 'landscape' — the screen AND the encoder.
 *
 * This is what actually rotates the app on iOS; the navigator's per-screen
 * `orientation` option does not do it on its own (measured on device — see
 * AppDelegate.swift).
 *
 * Returns a promise that resolves once the rotation has SETTLED (immediately
 * when nothing needed to move; after a bounded retry window otherwise — it
 * never rejects and never hangs). Await it when the next step must not race
 * the rotation — GoLiveScreen awaits it BEFORE navigating to the live screen,
 * which is what keeps the push transition, the rotation and the camera
 * hand-over from piling onto the main thread at once. Fire-and-forget callers
 * (App.js's per-route reconciliation) can ignore the result.
 *
 * iOS-only; Android's encoder derives orientation from the frame size it is
 * handed, so the call resolves immediately there.
 */
export function lockOrientation(orientation) {
  if (!StreamingModule || !StreamingModule.lockOrientation) return Promise.resolve();
  return StreamingModule.lockOrientation(orientation).catch(() => {});
}

// Physical-hold sensing for "Auto" orientation. Emits onDeviceOrientation
// with {orientation: 'portrait'|'landscape-left'|'landscape-right'|
// 'portraitUpsideDown'|'unknown'} — from the raw sensor, so it works even
// with the system rotation lock on. No-ops on older binaries.
export function startDeviceOrientationUpdates() {
  if (!StreamingModule || !StreamingModule.startDeviceOrientationUpdates) return;
  StreamingModule.startDeviceOrientationUpdates();
}

export function stopDeviceOrientationUpdates() {
  if (!StreamingModule || !StreamingModule.stopDeviceOrientationUpdates) return;
  StreamingModule.stopDeviceOrientationUpdates();
}

export function addEventListener(event, callback) {
  if (!emitter) return {remove: () => {}};
  return emitter.addListener(event, callback);
}

export default {
  startPreview,
  startStream,
  stopStream,
  updateOverlay,
  setOverlayVisible,
  setOverlayPosition,
  setAdaptiveEnabled,
  setMuted,
  setLocalRecording,
  setTorch,
  switchCamera,
  focusAt,
  setZoom,
  setExposureCompensation,
  setFocusMode,
  setWhiteBalance,
  getCameraCapabilities,
  isRotationLocked,
  getDeviceStatus,
  startDeviceOrientationUpdates,
  stopDeviceOrientationUpdates,
  lockOrientation,
  addSecondaryDestination,
  addEventListener,
  STREAM_EVENTS,
};
