import {Platform} from 'react-native';
import {
  check,
  request,
  requestNotifications,
  checkNotifications,
  PERMISSIONS,
  RESULTS,
} from 'react-native-permissions';

// Onboarding permission priming — cross-platform (iOS + Android) via
// react-native-permissions (RNPermissions, pod-installed). This is what lets us
// surface the OS camera/mic/notification prompts during onboarding instead of
// only lazily at stream time. The streaming screens still re-check at go-live.

const CAMERA = Platform.select({
  ios: PERMISSIONS.IOS.CAMERA,
  android: PERMISSIONS.ANDROID.CAMERA,
});
const MIC = Platform.select({
  ios: PERMISSIONS.IOS.MICROPHONE,
  android: PERMISSIONS.ANDROID.RECORD_AUDIO,
});

export const GRANTED = RESULTS.GRANTED;

const isGranted = s => s === RESULTS.GRANTED || s === RESULTS.LIMITED;

export async function checkCameraAndMic() {
  try {
    const camera = await check(CAMERA);
    const microphone = await check(MIC);
    return {camera, microphone, granted: isGranted(camera) && isGranted(microphone)};
  } catch {
    return {camera: RESULTS.UNAVAILABLE, microphone: RESULTS.UNAVAILABLE, granted: false};
  }
}

export async function requestCameraAndMic() {
  try {
    // Sequential so the two OS dialogs don't race on iOS.
    const camera = await request(CAMERA);
    const microphone = await request(MIC);
    return {camera, microphone, granted: isGranted(camera) && isGranted(microphone)};
  } catch {
    return {camera: RESULTS.UNAVAILABLE, microphone: RESULTS.UNAVAILABLE, granted: false};
  }
}

export async function requestNotificationPermission() {
  try {
    const {status} = await requestNotifications(['alert', 'sound', 'badge']);
    return {status, granted: isGranted(status)};
  } catch {
    return {status: RESULTS.UNAVAILABLE, granted: false};
  }
}

export async function checkNotificationPermission() {
  try {
    const {status} = await checkNotifications();
    return {status, granted: isGranted(status)};
  } catch {
    return {status: RESULTS.UNAVAILABLE, granted: false};
  }
}
