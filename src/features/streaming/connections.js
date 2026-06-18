import * as Keychain from 'react-native-keychain';

// Platform-agnostic store for OAuth "Connect" sessions (Twitch today, YouTube
// next). Each connection is the authorised account plus its tokens, persisted
// to the Keychain so "Connected" survives app restarts — mirroring how the
// stream-key store in utils/secureStorage.js is keyed per platform.
//
// Shape stored per platform:
//   { user: {id, login, displayName, avatarUrl}, accessToken,
//     refreshToken, expiresAt }   // expiresAt = epoch ms
//
// Lives in features/streaming (not utils/) because only the streaming flow
// consumes it, unlike the stream-key store which Settings also reads.

const SERVICE = 'com.padelscoreboard.connection';

const serviceFor = platform => `${SERVICE}.${platform}`;

export async function saveConnection(platform, data) {
  await Keychain.setGenericPassword(platform, JSON.stringify(data), {
    service: serviceFor(platform),
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getConnection(platform) {
  try {
    const creds = await Keychain.getGenericPassword({service: serviceFor(platform)});
    if (!creds) return null;
    return JSON.parse(creds.password);
  } catch {
    // Corrupt/unparseable entry — treat as not connected.
    return null;
  }
}

export async function clearConnection(platform) {
  await Keychain.resetGenericPassword({service: serviceFor(platform)});
}
