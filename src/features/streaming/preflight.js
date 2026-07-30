// Pre-flight — the checks a broadcaster runs before committing to air.
//
// Every one of these already existed somewhere in the codebase or on the
// device; none of them was surfaced before you were live. That is the wrong
// order: a dead mic or a 400 kbps uplink is cheap to fix thirty seconds before
// the match and impossible to fix during it.
//
// Deliberately ADVISORY. Nothing here blocks the GO LIVE button. Operators
// broadcast from car parks on tethered connections and know their setup better
// than a 1 MB probe does; the job is to tell them what they're walking into,
// not to argue. Severity maps to colour only.

import {measureUploadBps, classifyBandwidth} from './bandwidthCheck';
import {getDeviceStatus} from './StreamingBridge';

export const SEVERITY = {OK: 'ok', WARN: 'warn', BAD: 'bad', UNKNOWN: 'unknown'};

// Worst wins, so a single red check colours the whole strip.
const RANK = {[SEVERITY.OK]: 0, [SEVERITY.UNKNOWN]: 1, [SEVERITY.WARN]: 2, [SEVERITY.BAD]: 3};

export function worst(severities) {
  return severities.reduce(
    (acc, s) => (RANK[s] > RANK[acc] ? s : acc),
    SEVERITY.OK,
  );
}

// The probe uploads 1 MB. Cheap once, rude on every tab focus — a user
// flicking between Streams and Go Live would burn megabytes of someone's
// mobile data to re-answer a question that has not changed. Cache the reading
// and let the UI offer an explicit re-check.
const PROBE_TTL_MS = 120_000;
let lastProbe = null; // {bps, at}

export function cachedProbe() {
  if (!lastProbe) return null;
  if (Date.now() - lastProbe.at > PROBE_TTL_MS) return null;
  return lastProbe.bps;
}

export function invalidateProbe() {
  lastProbe = null;
}

/**
 * Uplink headroom against the bitrate we intend to encode at.
 *
 * classifyBandwidth already encodes the useful thresholds (1.5x target = ok,
 * 1.0x = borderline). We add the human sentence, because "2.1 Mbps" means
 * nothing to someone who has never chosen a bitrate.
 *
 * Pass `force` to bypass the cache (the user tapped "re-check").
 */
export async function checkNetwork(targetBps, {force = false} = {}) {
  let measured = force ? null : cachedProbe();
  if (measured == null) {
    measured = await measureUploadBps();
    if (measured) lastProbe = {bps: measured, at: Date.now()};
  }
  const verdict = classifyBandwidth(measured, targetBps);
  const mbps = measured ? (measured / 1_000_000).toFixed(1) : null;

  if (verdict === 'unknown') {
    return {
      id: 'network',
      severity: SEVERITY.UNKNOWN,
      label: 'Network',
      value: 'Not measured',
      detail: 'Could not probe your upload speed. Going live will still work.',
      measured: null,
    };
  }
  if (verdict === 'ok') {
    return {
      id: 'network',
      severity: SEVERITY.OK,
      label: 'Network',
      value: `${mbps} Mbps up`,
      detail: 'Comfortable headroom for this bitrate.',
      measured,
    };
  }
  if (verdict === 'borderline') {
    return {
      id: 'network',
      severity: SEVERITY.WARN,
      label: 'Network',
      value: `${mbps} Mbps up`,
      detail: 'Tight for this bitrate — expect the odd dropped frame.',
      measured,
    };
  }
  return {
    id: 'network',
    severity: SEVERITY.BAD,
    label: 'Network',
    value: `${mbps} Mbps up`,
    detail: 'Below your target bitrate. Drop to 720p or a lower bitrate.',
    measured,
  };
}

/**
 * Mic check.
 *
 * IMPORTANT — what this can and cannot know before you are live.
 *
 * The capture session deliberately does NOT attach the microphone during
 * preview: adding an audio input makes AVCaptureSession negotiate an audio
 * route on start (Bluetooth HFP alone can take seconds), which was the bulk of
 * the old black-camera delay. `attachAudioIfNeeded` runs at startStream, not
 * before. So there is no input level to read on this screen, and inventing a
 * green "Mic OK" from silence would be a lie the operator only discovers after
 * the match.
 *
 * What we CAN check honestly before air is that the mic is permitted and not
 * muted. Once a level actually exists (during the broadcast) the same function
 * grades it properly.
 *
 * @param peak    loudest sample seen recently, or null when not metering
 * @param muted   user has muted the mic
 * @param granted RECORD_AUDIO / NSMicrophoneUsage permission held
 */
export function checkAudio(peak, muted, granted = true) {
  if (!granted) {
    return {
      id: 'audio',
      severity: SEVERITY.BAD,
      label: 'Mic',
      value: 'No access',
      detail: 'Microphone permission is denied — the broadcast would be silent.',
    };
  }
  if (muted) {
    return {
      id: 'audio',
      severity: SEVERITY.WARN,
      label: 'Mic',
      value: 'Muted',
      detail: 'Your broadcast will have no commentary or court sound.',
    };
  }
  // No level available yet: the mic is attached when the stream starts.
  if (peak == null) {
    return {
      id: 'audio',
      severity: SEVERITY.OK,
      label: 'Mic',
      value: 'Ready',
      detail: 'Input is connected when the broadcast starts.',
    };
  }
  if (peak < 0.02) {
    return {
      id: 'audio',
      severity: SEVERITY.BAD,
      label: 'Mic',
      value: 'Silent',
      detail: 'No input detected. Check the mic is not blocked or in use elsewhere.',
    };
  }
  if (peak > 0.95) {
    return {
      id: 'audio',
      severity: SEVERITY.WARN,
      label: 'Mic',
      value: 'Clipping',
      detail: 'Input is peaking — move the phone back from the noise source.',
    };
  }
  return {id: 'audio', severity: SEVERITY.OK, label: 'Mic', value: 'Live', detail: 'Input detected.'};
}

// A long match on a hot phone is the classic mobile-broadcast failure. These
// thresholds assume the operator plugs in for anything serious; the warning is
// there for the ones who don't.
export function checkBattery(level, charging) {
  if (level == null) {
    return {id: 'battery', severity: SEVERITY.UNKNOWN, label: 'Battery', value: '—', detail: ''};
  }
  const pct = Math.round(level * 100);
  if (charging) {
    return {
      id: 'battery',
      severity: SEVERITY.OK,
      label: 'Battery',
      value: `${pct}% charging`,
      detail: 'On power — good for a full match.',
    };
  }
  if (pct <= 15) {
    return {
      id: 'battery',
      severity: SEVERITY.BAD,
      label: 'Battery',
      value: `${pct}%`,
      detail: 'Not enough for a match. Plug in before going live.',
    };
  }
  if (pct <= 40) {
    return {
      id: 'battery',
      severity: SEVERITY.WARN,
      label: 'Battery',
      value: `${pct}%`,
      detail: 'Streaming and encoding drain fast — consider plugging in.',
    };
  }
  return {id: 'battery', severity: SEVERITY.OK, label: 'Battery', value: `${pct}%`, detail: ''};
}

// Thermal state comes straight from the OS. A phone that is already "serious"
// or "critical" before encoding starts will throttle within minutes.
export function checkThermal(state) {
  if (!state || state === 'nominal') {
    return {id: 'thermal', severity: SEVERITY.OK, label: 'Device', value: 'Cool', detail: ''};
  }
  if (state === 'fair') {
    return {id: 'thermal', severity: SEVERITY.OK, label: 'Device', value: 'Warm', detail: ''};
  }
  if (state === 'serious') {
    return {
      id: 'thermal',
      severity: SEVERITY.WARN,
      label: 'Device',
      value: 'Hot',
      detail: 'The phone is already warm — quality may drop mid-match.',
    };
  }
  return {
    id: 'thermal',
    severity: SEVERITY.BAD,
    label: 'Device',
    value: 'Overheating',
    detail: 'Let the phone cool down, or the encoder will throttle almost immediately.',
  };
}

/**
 * Everything the device can tell us without a network call.
 * Returns nulls rather than throwing when the native binary predates the call.
 */
export async function readDeviceStatus() {
  try {
    const s = await getDeviceStatus();
    return s || {};
  } catch {
    return {};
  }
}
