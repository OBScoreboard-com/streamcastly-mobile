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
  } = config;
  return StreamingModule.startStream(
    rtmpUrl,
    width,
    height,
    fps,
    bitrate,
    audioSampleRate,
    audioBitrate,
  );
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
  addEventListener,
  STREAM_EVENTS,
};
