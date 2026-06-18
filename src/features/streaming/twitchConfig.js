import { SUPABASE_URL } from '../auth/supabase';

// Twitch "Connect" OAuth configuration.
//
// Twitch only accepts HTTPS redirect URIs, so the registered redirect is our
// Supabase Edge Function (which holds the client secret and bounces the auth
// code back into the app via the custom scheme below). See
// supabase/functions/twitch-oauth/index.ts.
//
// SETUP: register a Twitch application at https://dev.twitch.tv/console
//   • Client Type:   Confidential  (it gets a secret, kept server-side)
//   • Redirect URL:  the TWITCH_EXCHANGE_URL value below (HTTPS, exact match)
// Then put the secret in Supabase (NOT here):
//   supabase secrets set TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=…

// Public — safe to ship in the app. Paste your Twitch app's Client ID here.
export const TWITCH_CLIENT_ID = 's7jyezp6w5w9lalwzt9zkucw0ccews';

// Custom scheme the in-app auth browser watches for. Must match the URL scheme
// registered in ios/PadelScoreboard/Info.plist and the Android
// appAuthRedirectScheme manifest placeholder.
export const TWITCH_REDIRECT = 'padelscoreboard://twitch-auth';

// HTTPS redirect registered with Twitch + the endpoint the app calls to
// exchange/refresh tokens. Must EXACTLY match the redirect URL in the Twitch
// console (Twitch validates it on both the authorize and token requests).
export const TWITCH_EXCHANGE_URL = `${SUPABASE_URL}/functions/v1/twitch-oauth`;

// Scopes: read the channel stream key (keyless go-live) + set the stream title
// at go-live (optional "Live: A vs B" like PRISM).
export const TWITCH_SCOPES = ['channel:read:stream_key', 'channel:manage:broadcast'];

export const TWITCH_AUTHORIZE_URL = 'https://id.twitch.tv/oauth2/authorize';
export const TWITCH_HELIX = 'https://api.twitch.tv/helix';

export function isTwitchConfigured() {
  return TWITCH_CLIENT_ID !== 'REPLACE_WITH_TWITCH_CLIENT_ID' && !!TWITCH_CLIENT_ID;
}
