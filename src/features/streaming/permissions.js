import {Platform, PermissionsAndroid, Linking} from 'react-native';
import {dialog} from '../../components/ui';

const REQUIRED = () => [
  PermissionsAndroid.PERMISSIONS.CAMERA,
  PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
];

// A timeout guard for the request round-trip. See ensureStreamPermissions for
// why an Android permission promise can simply never settle.
const REQUEST_TIMEOUT_MS = 12_000;

/**
 * Are camera + mic ALREADY granted?
 *
 * `PermissionsAndroid.check` is a pure query: it never shows a dialog, never
 * touches the activity's permission-result plumbing, and always resolves. That
 * makes it safe to call at any moment, including during a rotation.
 */
export async function checkStreamPermissions() {
  if (Platform.OS !== 'android') return true;
  try {
    const results = await Promise.all(REQUIRED().map(p => PermissionsAndroid.check(p)));
    return results.every(Boolean);
  } catch {
    return false;
  }
}

// iOS shows the OS prompt automatically when AVCaptureSession touches the
// camera/mic. Android needs an explicit runtime request — without it, the
// RootEncoder prepareVideo()/prepareAudio() calls return false and the
// stream start fails with "Failed to prepare encoder".
//
// TWO GUARDS, both of which exist because of a real hang:
//
// 1. CHECK BEFORE REQUESTING. `requestMultiple` used to run unconditionally,
//    even when both permissions were already granted. That matters because
//    entering the live screen rotates the activity (Stream is landscape-locked,
//    everything else is portrait), and a permission request issued across an
//    activity recreation has its result delivered to the destroyed instance —
//    the JS promise then never settles, in either direction. Awaiting it stalls
//    the caller forever, which is exactly how the Go Live -> Stream transition
//    could park on "Starting camera…" indefinitely. A granted permission needs
//    no dialog, so the common path no longer goes near that machinery.
//
// 2. TIME OUT THE REQUEST ITSELF. When a prompt genuinely is needed we cannot
//    avoid `requestMultiple`, so it races a timer. Reporting "not granted"
//    after 12s is wrong-but-recoverable; hanging forever is neither.
export async function ensureStreamPermissions() {
  if (Platform.OS !== 'android') {
    return {granted: true, neverAskAgain: false};
  }

  if (await checkStreamPermissions()) {
    return {granted: true, neverAskAgain: false};
  }

  const required = REQUIRED();
  let results;
  // Promise.race does not cancel the loser, so the timer is cleared explicitly
  // — otherwise every permission request left a live 12s timeout behind it.
  let timer;
  try {
    results = await Promise.race([
      PermissionsAndroid.requestMultiple(required),
      new Promise((_, rej) => {
        timer = setTimeout(
          () => rej(new Error('permission request timed out')),
          REQUEST_TIMEOUT_MS,
        );
      }),
    ]);
  } catch {
    // Timed out or threw. Re-read the real state: the user may well have
    // granted the permission in a dialog whose result we never received.
    const granted = await checkStreamPermissions();
    return {granted, neverAskAgain: false};
  } finally {
    clearTimeout(timer);
  }

  const granted = required.every(
    p => results[p] === PermissionsAndroid.RESULTS.GRANTED,
  );
  const neverAskAgain = required.some(
    p => results[p] === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
  );
  return {granted, neverAskAgain};
}

// Shared alert so both streaming screens (Preview + Live) show the same
// copy and deep-link behavior when the user denies — or has previously
// "don't ask again"ed — camera/mic permission.
export function showStreamPermissionAlert(neverAskAgain) {
  dialog.alert(
    'Camera & Microphone Required',
    neverAskAgain
      ? 'Permissions are blocked. Enable Camera and Microphone in Settings to broadcast.'
      : 'Stream Castly needs camera and microphone access to broadcast your match.',
    neverAskAgain
      ? [
          {text: 'Cancel', style: 'cancel'},
          {text: 'Open Settings', onPress: () => Linking.openSettings()},
        ]
      : [{text: 'OK'}],
  );
}
