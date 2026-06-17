import {Platform, PermissionsAndroid, Linking} from 'react-native';
import {dialog} from '../../components/ui';

// iOS shows the OS prompt automatically when AVCaptureSession touches the
// camera/mic. Android needs an explicit runtime request — without it, the
// RootEncoder prepareVideo()/prepareAudio() calls return false and the
// stream start fails with "Failed to prepare encoder".
export async function ensureStreamPermissions() {
  if (Platform.OS !== 'android') {
    return {granted: true, neverAskAgain: false};
  }

  const required = [
    PermissionsAndroid.PERMISSIONS.CAMERA,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ];
  const results = await PermissionsAndroid.requestMultiple(required);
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
      : 'Padel Scoreboard needs camera and microphone access to broadcast your match.',
    neverAskAgain
      ? [
          {text: 'Cancel', style: 'cancel'},
          {text: 'Open Settings', onPress: () => Linking.openSettings()},
        ]
      : [{text: 'OK'}],
  );
}
