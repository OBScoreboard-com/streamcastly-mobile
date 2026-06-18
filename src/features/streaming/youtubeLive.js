import {authorize, refresh} from 'react-native-app-auth';
import {
  YOUTUBE_CLIENT_ID,
  YOUTUBE_REDIRECT,
  YOUTUBE_SCOPES,
  GOOGLE_ISSUER,
  isYouTubeConfigured,
} from './youtubeConfig';
import {saveConnection, getConnection, clearConnection} from './connections';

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
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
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
  if (conn.expiresAt && conn.expiresAt - Date.now() > REFRESH_SKEW_MS) {
    return conn.accessToken;
  }
  if (!conn.refreshToken) return conn.accessToken; // best effort
  const t = await refresh(authConfig(), {refreshToken: conn.refreshToken});
  await saveConnection(PLATFORM, {
    ...conn,
    accessToken: t.accessToken,
    refreshToken: t.refreshToken || conn.refreshToken,
    expiresAt: expiryMs(t),
  });
  return t.accessToken;
}

function pickResolution(height) {
  if (height >= 2160) return '2160p';
  if (height >= 1440) return '1440p';
  if (height >= 1080) return '1080p';
  if (height >= 720) return '720p';
  if (height >= 480) return '480p';
  return 'variable';
}

// Create a fresh broadcast + stream, bind them, and return the ingest details.
// `enableAutoStart` makes YouTube flip the broadcast to "live" as soon as it
// receives the encoder feed, so the user doesn't need a manual "start" step.
export async function createYouTubeBroadcast({title, privacy = 'public', height = 720, fps = 30, startInSeconds = 60}) {
  const token = await ensureToken();

  const stream = await api(token, 'POST', '/liveStreams?part=snippet,cdn,contentDetails', {
    snippet: {title: title || 'Live stream'},
    cdn: {
      ingestionType: 'rtmp',
      resolution: pickResolution(height),
      frameRate: fps >= 60 ? '60fps' : '30fps',
    },
    contentDetails: {isReusable: false},
  });

  const ingestion = stream.cdn?.ingestionInfo || {};
  if (!ingestion.ingestionAddress || !ingestion.streamName) {
    throw new Error('YouTube did not return an ingest address.');
  }
  const rtmpUrl = `${ingestion.ingestionAddress.replace(/\/$/, '')}/${ingestion.streamName}`;

  const startTime = new Date(Date.now() + startInSeconds * 1000).toISOString();
  const broadcast = await api(token, 'POST', '/liveBroadcasts?part=snippet,status,contentDetails', {
    snippet: {title: title || 'Live stream', scheduledStartTime: startTime},
    status: {privacyStatus: privacy, selfDeclaredMadeForKids: false},
    contentDetails: {enableAutoStart: true, enableAutoStop: true},
  });

  await api(
    token,
    'POST',
    `/liveBroadcasts/bind?id=${broadcast.id}&streamId=${stream.id}&part=id,contentDetails`,
  );

  return {
    rtmpUrl,
    watchUrl: `https://www.youtube.com/watch?v=${broadcast.id}`,
    broadcastId: broadcast.id,
    streamId: stream.id,
  };
}
