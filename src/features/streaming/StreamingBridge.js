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

export function lockOrientation(orientation) {
  if (!StreamingModule || !StreamingModule.lockOrientation) return;
  StreamingModule.lockOrientation(orientation);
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
  setTorch,
  switchCamera,
  focusAt,
  setZoom,
  lockOrientation,
  addSecondaryDestination,
  addEventListener,
  STREAM_EVENTS,
};
