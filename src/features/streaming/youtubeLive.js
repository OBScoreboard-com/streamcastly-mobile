import {GoogleSignin} from '@react-native-google-signin/google-signin';

// YouTube "Connect" integration. Authorises the user's Google account for the
// YouTube scope (on top of the app's existing Google sign-in) and drives the
// YouTube Data API v3 Live Streaming endpoints so the user never has to copy a
// stream key — we create the broadcast + stream, bind them, and hand the
// ingest URL back to the native streamer.
//
// SETUP REQUIRED (one-time, in the Google Cloud project that owns the OAuth
// client IDs in features/auth/supabase.js):
//   1. Enable "YouTube Data API v3".
//   2. On the OAuth consent screen add the scope below. It's a *sensitive*
//      scope, so until the app passes Google verification only test users you
//      add there can connect.
//   3. The channel must be enabled for live streaming (verified phone number).

const YT_SCOPE = 'https://www.googleapis.com/auth/youtube';
const API = 'https://www.googleapis.com/youtube/v3';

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

// Ensure the signed-in Google account has granted the YouTube scope, returning
// a fresh access token. Handles the email/password user (not yet signed into
// Google) and incremental scope grants.
async function ensureAccessToken() {
  await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});

  let current = (await GoogleSignin.getCurrentUser?.()) ?? null;
  if (!current) {
    const res = await GoogleSignin.signIn();
    current = res?.data ?? res ?? null;
  }

  const granted = current?.scopes || current?.data?.scopes || [];
  if (!granted.includes(YT_SCOPE)) {
    try {
      await GoogleSignin.addScopes({scopes: [YT_SCOPE]});
    } catch {
      // Some platforms require a fresh interactive sign-in to widen scope.
      await GoogleSignin.signIn({scopes: [YT_SCOPE]});
    }
  }

  const {accessToken} = await GoogleSignin.getTokens();
  if (!accessToken) throw new Error('Could not obtain a Google access token.');
  return accessToken;
}

// Connect (authorise) the account and read back the channel name for display.
// Does NOT create a broadcast — that happens at go-live time.
export async function connectYouTube() {
  const accessToken = await ensureAccessToken();
  const json = await api(accessToken, 'GET', '/channels?part=snippet&mine=true');
  const item = json.items?.[0];
  if (!item) {
    throw new Error('No YouTube channel found on this Google account.');
  }
  return {
    accessToken,
    channel: {id: item.id, title: item.snippet?.title || 'YouTube'},
  };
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
  const token = await ensureAccessToken();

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
