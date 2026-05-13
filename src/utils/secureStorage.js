import * as Keychain from 'react-native-keychain';

const STREAM_KEY_SERVICE = 'com.padelscoreboard.streamkey';

export async function saveStreamKey(platform, key) {
  console.log("saving this key", `${STREAM_KEY_SERVICE}.${platform}`);
  await Keychain.setGenericPassword(platform, key, {
    service: `${STREAM_KEY_SERVICE}.${platform}`,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function loadStreamKey(platform) {
  console.log("loading this key", `${STREAM_KEY_SERVICE}.${platform}`);
  const creds = await Keychain.getGenericPassword({
    service: `${STREAM_KEY_SERVICE}.${platform}`,
  });
  return creds ? creds.password : '';
}

export async function deleteStreamKey(platform) {
  console.log("deleting this key", `${STREAM_KEY_SERVICE}.${platform}`);
  await Keychain.resetGenericPassword({
    service: `${STREAM_KEY_SERVICE}.${platform}`,
  });
}
