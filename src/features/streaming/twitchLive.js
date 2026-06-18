import InAppBrowser from 'react-native-inappbrowser-reborn';
import {
  TWITCH_CLIENT_ID,
  TWITCH_REDIRECT,
  TWITCH_EXCHANGE_URL,
  TWITCH_SCOPES,
  TWITCH_AUTHORIZE_URL,
  TWITCH_HELIX,
  isTwitchConfigured,
} from './twitchConfig';
import {saveConnection, getConnection, clearConnection} from './connections';

// Twitch "Connect" integration — the Twitch analogue of youtubeLive.js.
//
// Unlike YouTube, Twitch needs no broadcast object: we OAuth the account, read
// the channel's stream key via Helix, optionally set the stream title, then
// push RTMP to the ingest. The OAuth code→token exchange happens server-side
// in the Supabase Edge Function (it holds the client secret); the app only
// captures the auth code through an in-app browser and hands it over.

const PLATFORM = 'twitch';
// Refresh the access token when it's within this window of expiring.
const REFRESH_SKEW_MS = 5 * 60 * 1000;

function friendlyError(status, fallback) {
  switch (status) {
    case 401:
      return 'Your Twitch sign-in expired. Reconnect to continue.';
    case 403:
      return 'Twitch access was not granted. Reconnect and allow the requested permissions.';
    case 429:
      return 'Twitch is rate-limiting requests. Try again in a moment.';
    default:
      return fallback || 'Twitch request failed.';
  }
}

async function helix(token, method, path, body) {
  const res = await fetch(`${TWITCH_HELIX}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Client-Id': TWITCH_CLIENT_ID,
      ...(body ? {'Content-Type': 'application/json'} : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(friendlyError(res.status, json?.message || `Twitch API error (${res.status})`));
  }
  // 204 (e.g. PATCH channel) has no body.
  if (res.status === 204) return null;
  return res.json().catch(() => ({}));
}

// Random, URL-safe state for CSRF protection on the auth round-trip.
function randomState() {
  let s = '';
  for (let i = 0; i < 4; i++) s += Math.random().toString(36).slice(2);
  return s;
}

function parseRedirect(url) {
  // The bounce returns padelscoreboard://twitch-auth?code=…&state=…[&error=…]
  const out = {};
  const q = String(url || '').split('?')[1];
  if (!q) return out;
  for (const pair of q.split('&')) {
    const [k, v] = pair.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v || '');
  }
  return out;
}

async function exchange(action, payload) {
  const res = await fetch(TWITCH_EXCHANGE_URL, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action, ...payload}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.error) {
    throw new Error(json?.error_description || json?.error || 'Twitch token exchange failed.');
  }
  return json; // { access_token, refresh_token, expires_in }
}

function persist(user, tokens) {
  return saveConnection(PLATFORM, {
    user,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + (Number(tokens.expires_in) || 0) * 1000,
  });
}

// Read back the authorised channel (id/login/display name/avatar) for display.
async function fetchUser(accessToken) {
  const json = await helix(accessToken, 'GET', '/users');
  const u = json?.data?.[0];
  if (!u) throw new Error('Could not read your Twitch account.');
  return {
    id: u.id,
    login: u.login,
    displayName: u.display_name || u.login,
    avatarUrl: u.profile_image_url || null,
  };
}

// Connect (authorise) the account and read back the channel for display.
// Does NOT fetch the stream key — that happens at go-live (getTwitchStreamKey).
export async function connectTwitch() {
  if (!isTwitchConfigured()) {
    throw new Error('Twitch is not configured yet. Add your Client ID in twitchConfig.js.');
  }
  if (!(await InAppBrowser.isAvailable())) {
    throw new Error('No in-app browser available for Twitch sign-in.');
  }

  const state = randomState();
  const authUrl =
    `${TWITCH_AUTHORIZE_URL}?response_type=code` +
    `&client_id=${encodeURIComponent(TWITCH_CLIENT_ID)}` +
    `&redirect_uri=${encodeURIComponent(TWITCH_EXCHANGE_URL)}` +
    `&scope=${encodeURIComponent(TWITCH_SCOPES.join(' '))}` +
    `&state=${encodeURIComponent(state)}` +
    `&force_verify=true`;

  const result = await InAppBrowser.openAuth(authUrl, TWITCH_REDIRECT, {
    ephemeralWebSession: false,
    showTitle: false,
    enableUrlBarHiding: true,
  });

  if (result.type !== 'success' || !result.url) {
    throw new Error('Twitch sign-in was cancelled.');
  }
  const params = parseRedirect(result.url);
  if (params.error) {
    throw new Error(params.error_description || 'Twitch sign-in was denied.');
  }
  if (params.state !== state) {
    throw new Error('Twitch sign-in failed a security check. Please try again.');
  }
  if (!params.code) {
    throw new Error('Twitch did not return an authorization code.');
  }

  const tokens = await exchange('exchange', {
    code: params.code,
    redirect_uri: TWITCH_EXCHANGE_URL,
  });
  const user = await fetchUser(tokens.access_token);
  await persist(user, tokens);
  return {user};
}

export async function disconnectTwitch() {
  await clearConnection(PLATFORM);
}

// Return a valid (refreshed if needed) access token + the stored connection.
async function ensureToken() {
  const conn = await getConnection(PLATFORM);
  if (!conn?.accessToken) throw new Error('Twitch is not connected.');
  if (conn.expiresAt && conn.expiresAt - Date.now() > REFRESH_SKEW_MS) {
    return conn;
  }
  if (!conn.refreshToken) return conn; // best effort; API call will 401 if dead
  const tokens = await exchange('refresh', {refresh_token: conn.refreshToken});
  // Twitch may rotate the refresh token; keep the newest.
  const next = {
    ...conn,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || conn.refreshToken,
    expiresAt: Date.now() + (Number(tokens.expires_in) || 0) * 1000,
  };
  await saveConnection(PLATFORM, next);
  return next;
}

// Read the channel's persistent stream key (scope: channel:read:stream_key).
export async function getTwitchStreamKey() {
  const conn = await ensureToken();
  const json = await helix(conn.accessToken, 'GET', `/streams/key?broadcaster_id=${conn.user.id}`);
  const key = json?.data?.[0]?.stream_key;
  if (!key) throw new Error('Twitch did not return a stream key.');
  return key;
}

// Optionally set the channel's stream title before going live (best-effort;
// failures here must not block the stream). Scope: channel:manage:broadcast.
export async function setTwitchChannel({title}) {
  if (!title) return;
  try {
    const conn = await ensureToken();
    await helix(conn.accessToken, 'PATCH', `/channels?broadcaster_id=${conn.user.id}`, {title});
  } catch {
    // Non-fatal — the broadcast still goes live with the previous title.
  }
}

// Static fallback ingest. The legacy global `live.twitch.tv` host completes the
// RTMP handshake but can reject the publish on some accounts/regions; prefer a
// regional `*.contribute.live-video.net` server from twitchIngestUrl() below.
export function buildTwitchRtmp(streamKey) {
  return `rtmp://live.twitch.tv/app/${streamKey}`;
}

// Resolve the RTMP ingest URL the way real encoders do: query Twitch's live
// ingest server list and use the recommended regional endpoint
// (rtmp://<region>.contribute.live-video.net/app/<key>). Falls back to the
// global host if the list can't be fetched. `url_template` carries a literal
// "{stream_key}" placeholder we substitute.
export async function twitchIngestUrl(streamKey) {
  try {
    const res = await fetch('https://ingest.twitch.tv/ingests');
    const json = await res.json();
    const list = Array.isArray(json?.ingests) ? json.ingests : [];
    // `availability` is 1.0 for healthy servers; the list is priority-ordered,
    // so the first healthy entry is a good default without latency probing.
    const pick = list.find(i => i?.url_template && i.availability >= 1) || list.find(i => i?.url_template);
    if (pick?.url_template) {
      const url = pick.url_template.replace('{stream_key}', streamKey);
      console.log('[twitch] ingest', pick.name, '→', url.replace(streamKey, '***'));
      return url;
    }
  } catch (e) {
    console.log('[twitch] ingest list failed, using fallback:', e?.message);
  }
  return buildTwitchRtmp(streamKey);
}

export function watchUrlForTwitch(login) {
  return login ? `https://twitch.tv/${login}` : null;
}
