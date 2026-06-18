// YouTube "Connect" OAuth configuration.
//
// YouTube uses its OWN Google Cloud project + OAuth client, completely separate
// from the app's Google LOGIN (which goes through Supabase / the native
// GoogleSignin in features/auth). This decoupling means wiring YouTube here
// never touches the login flow. We use react-native-app-auth with Google's
// native iOS OAuth client (PKCE, no client secret, no backend).
//
// SETUP (one-time, in your YouTube Google Cloud project):
//   1. Create an OAuth client of type "iOS" → gives a Client ID + a plist with
//      CLIENT_ID and REVERSED_CLIENT_ID. Paste both below.
//   2. Add the REVERSED_CLIENT_ID as a URL scheme in ios/PadelScoreboard/
//      Info.plist (a CFBundleURLTypes entry).
//   3. Enable "YouTube Data API v3" (APIs & Services → Library).
//   4. OAuth consent screen → add the scope below (sensitive) + add your
//      Google account under "Test users".
//   5. The channel must have live streaming enabled (verified phone; up to 24h).

// From the plist: CLIENT_ID (…apps.googleusercontent.com). Public — safe in-app.
export const YOUTUBE_CLIENT_ID =
  '285369118536-vkpnfir8o6uf8t5v9u5fv9qr4us5ikac.apps.googleusercontent.com';

// From the plist: REVERSED_CLIENT_ID (com.googleusercontent.apps.<suffix>).
// Must also be registered as a URL scheme in Info.plist.
export const YOUTUBE_REVERSED_CLIENT_ID =
  'com.googleusercontent.apps.285369118536-vkpnfir8o6uf8t5v9u5fv9qr4us5ikac';

// app-auth redirect for a Google iOS client: the reversed client id scheme.
export const YOUTUBE_REDIRECT = `${YOUTUBE_REVERSED_CLIENT_ID}:/oauth2redirect/google`;

export const YOUTUBE_SCOPES = ['https://www.googleapis.com/auth/youtube'];

export const GOOGLE_ISSUER = 'https://accounts.google.com';

export function isYouTubeConfigured() {
  return (
    YOUTUBE_CLIENT_ID !== 'REPLACE_WITH_YOUTUBE_IOS_CLIENT_ID' &&
    !!YOUTUBE_CLIENT_ID &&
    !YOUTUBE_REVERSED_CLIENT_ID.includes('REPLACE_WITH_SUFFIX')
  );
}
