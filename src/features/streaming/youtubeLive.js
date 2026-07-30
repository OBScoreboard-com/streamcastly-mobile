import {authorize} from 'react-native-app-auth';
import {
  YOUTUBE_CLIENT_ID,
  YOUTUBE_REDIRECT,
  YOUTUBE_SCOPES,
  GOOGLE_ISSUER,
  isYouTubeConfigured,
} from './youtubeConfig';
import {saveConnection, getConnection, clearConnection} from './connections';

// Every network step gets a hard bound. A hung request must become a precise,
// user-facing error naming the step — an unbounded await here is exactly how
// GO LIVE sat on "PREPARING…" forever on device.
const STEP_TIMEOUT_MS = 10_000;

function timed(promise, label, ms = STEP_TIMEOUT_MS) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out.`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

// YouTube "Connect" integration. Authorises a Google account for the YouTube
// scope through its OWN OAuth client (react-native-app-auth + PKCE against a
// dedicated Google Cloud project) — independent of the app's Google LOGIN, so
// connecting YouTube never affects Supabase auth. We then drive the YouTube
// Data API v3 Live Streaming endpoints so the user never copies a stream key:
// we create the broadcast + stream, bind them, and hand the ingest URL back to
// the native streamer.
//
// One-time Google Cloud setup lives in youtubeConfig.js.

const API = 'https://www.googleapis.com/youtube/v3';
const PLATFORM = 'youtube';
const REFRESH_SKEW_MS = 5 * 60 * 1000;

function friendlyError(reason, fallback) {
  switch (reason) {
    case 'liveStreamingNotEnabled':
      return "This YouTube channel isn't enabled for live streaming yet. Enable it in YouTube Studio (it can take up to 24h), then try again.";
    case 'insufficientPermissions':
    case 'forbidden':
      return 'YouTube access was not granted. Reconnect and allow “Manage your YouTube account”.';
    case 'quotaExceeded':
    case 'rateLimitExceeded':
      return 'YouTube API quota reached. Try again later.';
    case 'invalidCredentials':
    case 'authError':
      return 'Your YouTube sign-in expired. Reconnect to continue.';
    default:
      return fallback || 'YouTube request failed.';
  }
}

async function api(token, method, path, body) {
  const step = `${method} ${path.split('?')[0]}`;
  const res = await timed(
    fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
    `YouTube request (${step})`,
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = json?.error?.errors?.[0]?.reason;
    const err = new Error(friendlyError(reason, json?.error?.message || `YouTube API error (${res.status})`));
    err.reason = reason;
    throw err;
  }
  return json;
}

const authConfig = () => ({
  issuer: GOOGLE_ISSUER,
  clientId: YOUTUBE_CLIENT_ID,
  redirectUrl: YOUTUBE_REDIRECT,
  scopes: YOUTUBE_SCOPES,
  // Ask for a refresh token so a persisted connection survives token expiry.
  additionalParameters: {access_type: 'offline', prompt: 'consent'},
});

function expiryMs(result) {
  const d = result?.accessTokenExpirationDate;
  const ms = d ? Date.parse(d) : 0;
  return Number.isFinite(ms) ? ms : 0;
}

function persist(channel, tokens) {
  return saveConnection(PLATFORM, {
    user: {
      id: channel.id,
      login: null,
      displayName: channel.title,
      avatarUrl: channel.avatarUrl,
    },
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: expiryMs(tokens),
  });
}

async function fetchChannel(token) {
  const json = await api(token, 'GET', '/channels?part=snippet&mine=true');
  const item = json.items?.[0];
  if (!item) throw new Error('No YouTube channel found on this Google account.');
  return {
    id: item.id,
    title: item.snippet?.title || 'YouTube',
    avatarUrl: item.snippet?.thumbnails?.default?.url || null,
  };
}

// Connect (authorise) the account and read back the channel name for display.
// Persists tokens so the connection survives restarts. Does NOT create a
// broadcast — that happens at go-live (createYouTubeBroadcast).
export async function connectYouTube() {
  if (!isYouTubeConfigured()) {
    throw new Error('YouTube isn’t configured yet. Add your iOS client ID + reversed client ID in youtubeConfig.js.');
  }
  const tokens = await authorize(authConfig());
  const channel = await fetchChannel(tokens.accessToken);
  await persist(channel, tokens);
  return {channel};
}

export async function disconnectYouTube() {
  await clearConnection(PLATFORM);
}

// Return a valid (refreshed if needed) access token from the stored connection.
async function ensureToken() {
  const conn = await getConnection(PLATFORM);
  if (!conn?.accessToken) throw new Error('YouTube is not connected.');
  const remainingMs = (conn.expiresAt || 0) - Date.now();
  if (conn.expiresAt && remainingMs > REFRESH_SKEW_MS) {
    return conn.accessToken;
  }
  if (!conn.refreshToken) return conn.accessToken; // best effort
  // Refresh via a plain token-endpoint POST, not react-native-app-auth's
  // refresh(): the library round-trips through OIDC discovery and a native
  // session, and a stale one can park the promise without resolving. A Google
  // installed-app client needs no secret for this call, so a bounded fetch is
  // both simpler and impossible to hang.
  const res = await timed(
    fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body:
        `client_id=${encodeURIComponent(YOUTUBE_CLIENT_ID)}` +
        '&grant_type=refresh_token' +
        `&refresh_token=${encodeURIComponent(conn.refreshToken)}`,
    }),
    'YouTube sign-in refresh',
  );
  const t = await res.json().catch(() => ({}));
  if (!res.ok || !t.access_token) {
    throw new Error('Your YouTube sign-in expired. Reconnect YouTube in Destinations and try again.');
  }
  await saveConnection(PLATFORM, {
    ...conn,
    accessToken: t.access_token,
    refreshToken: conn.refreshToken,
    expiresAt: Date.now() + (Number(t.expires_in) || 3600) * 1000,
  });
  return t.access_token;
}

function pickResolution(height) {
  if (height >= 2160) return '2160p';
  if (height >= 1440) return '1440p';
  if (height >= 1080) return '1080p';
  if (height >= 720) return '720p';
  if (height >= 480) return '480p';
  return 'variable';
}

// Warm the YouTube session before it is needed. Fire-and-forget: the Go Live
// viewfinder calls this on focus so an expiring token is refreshed while the
// operator is still framing the shot, keeping the refresh round-trip out of
// the GO LIVE press. Failures are irrelevant here — the real call surfaces
// them properly at go-live.
export function prewarmYouTube() {
  ensureToken().catch(() => {});
}

async function insertStream(token, title, height, fps) {
  const stream = await api(token, 'POST', '/liveStreams?part=snippet,cdn,contentDetails', {
    snippet: {title: title || 'Live stream'},
    cdn: {
      ingestionType: 'rtmp',
      resolution: pickResolution(height),
      frameRate: fps >= 60 ? '60fps' : '30fps',
    },
    // Reusable: this stream (and its ingest URL) is cached on the connection
    // and BOUND TO EVERY FUTURE BROADCAST instead of being recreated per
    // go-live. One less network round trip on the GO LIVE press, and no more
    // piling up single-use streams on the channel.
    contentDetails: {isReusable: true},
  });
  const ingestion = stream.cdn?.ingestionInfo || {};
  if (!ingestion.ingestionAddress || !ingestion.streamName) {
    throw new Error('YouTube did not return an ingest address.');
  }
  return {
    id: stream.id,
    rtmpUrl: `${ingestion.ingestionAddress.replace(/\/$/, '')}/${ingestion.streamName}`,
  };
}

function insertBroadcast(token, title, privacy, startInSeconds) {
  const startTime = new Date(Date.now() + startInSeconds * 1000).toISOString();
  return api(token, 'POST', '/liveBroadcasts?part=snippet,status,contentDetails', {
    snippet: {title: title || 'Live stream', scheduledStartTime: startTime},
    status: {privacyStatus: privacy, selfDeclaredMadeForKids: false},
    contentDetails: {enableAutoStart: true, enableAutoStop: true},
  });
}

function bind(token, broadcastId, streamId) {
  return api(
    token,
    'POST',
    `/liveBroadcasts/bind?id=${broadcastId}&streamId=${streamId}&part=id,contentDetails`,
  );
}

// Create a broadcast bound to an ingest stream and return the ingest details.
// `enableAutoStart` makes YouTube flip the broadcast to "live" as soon as it
// receives the encoder feed, so the user doesn't need a manual "start" step.
//
// LATENCY IS THE DESIGN CONSTRAINT here — this runs under the GO LIVE press
// ("PREPARING…"), so every round trip is felt:
//   - The ingest stream is created ONCE (reusable), cached on the connection,
//     and only re-created if binding to it fails (deleted in Studio, etc.).
//   - The broadcast insert runs IN PARALLEL with the stream insert when a
//     fresh stream is needed.
// Steady state is therefore two sequential calls (insert broadcast → bind);
// first-ever go-live is two round-trip *times* (parallel inserts → bind).
export async function createYouTubeBroadcast({title, privacy = 'public', height = 720, fps = 30, startInSeconds = 60}) {
  const token = await ensureToken();
  const conn = await getConnection(PLATFORM);
  const cached = conn?.ytStream?.id && conn?.ytStream?.rtmpUrl ? conn.ytStream : null;

  if (cached) {
    const broadcast = await insertBroadcast(token, title, privacy, startInSeconds);
    try {
      await bind(token, broadcast.id, cached.id);
      return {
        rtmpUrl: cached.rtmpUrl,
        watchUrl: `https://www.youtube.com/watch?v=${broadcast.id}`,
        broadcastId: broadcast.id,
        streamId: cached.id,
      };
    } catch (e) {
      // The cached stream is gone (deleted in YouTube Studio, account change).
      // Fall through to a fresh stream and rebind the SAME broadcast — no
      // wasted broadcast, one extra round trip only on this unhappy path.
      const stream = await insertStream(token, title, height, fps);
      await bind(token, broadcast.id, stream.id);
      await saveConnection(PLATFORM, {...conn, ytStream: stream});
      return {
        rtmpUrl: stream.rtmpUrl,
        watchUrl: `https://www.youtube.com/watch?v=${broadcast.id}`,
        broadcastId: broadcast.id,
        streamId: stream.id,
      };
    }
  }

  const [stream, broadcast] = await Promise.all([
    insertStream(token, title, height, fps),
    insertBroadcast(token, title, privacy, startInSeconds),
  ]);
  await bind(token, broadcast.id, stream.id);
  await saveConnection(PLATFORM, {...(conn || {}), ytStream: stream});

  return {
    rtmpUrl: stream.rtmpUrl,
    watchUrl: `https://www.youtube.com/watch?v=${broadcast.id}`,
    broadcastId: broadcast.id,
    streamId: stream.id,
  };
}
