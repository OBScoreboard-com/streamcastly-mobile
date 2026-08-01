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
    // invalid_grant = the refresh token itself is dead (revoked in the Google
    // account, or expired — OAuth apps in "testing" mode expire refresh
    // tokens after 7 days). Definitive and unrecoverable: CLEAR the stored
    // connection so the viewfinder stops offering a YouTube destination that
    // can only fail, and the Connect flow takes over. Raw Google messages
    // ("Token has been expired or revoked.") never reach the operator.
    if (t.error === 'invalid_grant') {
      await clearConnection(PLATFORM).catch(() => {});
      const err = new Error(
        'Your YouTube session has expired. Reconnect your YouTube account in Destinations, then go live again.',
      );
      err.code = 'YT_RECONNECT';
      throw err;
    }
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

// A valid access token for auxiliary YouTube features (live chat polling).
// Same refresh path as go-live; throws when not connected.
export function getYouTubeAccessToken() {
  return ensureToken();
}

// The broadcast id embedded in a watch URL (?v=...). The one identifier the
// live screen reliably carries for auxiliary calls (stats, chat, ending).
export function videoIdFromWatchUrl(watchUrl) {
  const m = String(watchUrl || '').match(/[?&]v=([\w-]+)/);
  return m ? m[1] : null;
}

// Live audience numbers for the HUD (PRISM shows these beside the timer).
// videos.list costs 1 quota unit — cheap enough to poll every ~30s.
export async function fetchLiveStats(videoId) {
  const token = await ensureToken();
  const json = await api(
    token,
    'GET',
    `/videos?part=liveStreamingDetails,statistics&id=${encodeURIComponent(videoId)}`,
  );
  const item = json.items?.[0];
  if (!item) return null;
  return {
    viewers: Number(item.liveStreamingDetails?.concurrentViewers) || 0,
    likes: Number(item.statistics?.likeCount) || 0,
    views: Number(item.statistics?.viewCount) || 0,
  };
}

// Explicitly finish the broadcast on YouTube ("End the YouTube session too").
// Without this the card lingers until auto-stop notices the feed is gone
// (a minute or more). Best-effort at the call site.
export async function endYouTubeBroadcast(videoId) {
  const token = await ensureToken();
  await api(
    token,
    'POST',
    `/liveBroadcasts/transition?broadcastStatus=complete&id=${encodeURIComponent(videoId)}&part=status`,
  );
}

// Resolve the active live-chat id for a video/broadcast. Empty until the
// broadcast actually goes live, so callers retry.
export async function getLiveChatId(videoId) {
  const token = await ensureToken();
  const json = await api(
    token,
    'GET',
    `/videos?part=liveStreamingDetails&id=${encodeURIComponent(videoId)}`,
  );
  return json.items?.[0]?.liveStreamingDetails?.activeLiveChatId || null;
}

// One page of live chat messages. Returns {messages, nextPageToken,
// pollingIntervalMillis} in the API's own shape, mapped down to what the chat
// panel renders.
export async function fetchLiveChatMessages(liveChatId, pageToken) {
  const token = await ensureToken();
  const page = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
  const json = await api(
    token,
    'GET',
    `/liveChat/messages?liveChatId=${encodeURIComponent(liveChatId)}&part=snippet,authorDetails&maxResults=200${page}`,
  );
  return {
    messages: (json.items || []).map(m => ({
      id: m.id,
      author: m.authorDetails?.displayName || 'viewer',
      text: m.snippet?.displayMessage || '',
      color: null,
    })),
    nextPageToken: json.nextPageToken || null,
    pollingIntervalMillis: Number(json.pollingIntervalMillis) || 5000,
  };
}

async function insertStream(token, title, height, fps) {
  const stream = await api(token, 'POST', '/liveStreams?part=snippet,cdn,contentDetails', {
    snippet: {title: title || 'Live stream'},
    cdn: {
      ingestionType: 'rtmp',
      resolution: pickResolution(height),
      frameRate: fps >= 60 ? '60fps' : '30fps',
    },
    // SINGLE-USE, deliberately. A reusable stream key shared across go-lives
    // is how "my title/description aren't reflecting" happened: binding the
    // shared key to a new broadcast doesn't unbind older ones, so the encoder
    // feed could resume a previous still-live broadcast (auto-stop lags the
    // feed by a minute+) or start a stale upcoming one — the viewer then sees
    // THAT broadcast's metadata, while ours sits unstarted. One stream per
    // broadcast makes the ingest key unambiguous.
    contentDetails: {isReusable: false},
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

function insertBroadcast(token, title, privacy, startInSeconds, description) {
  const startTime = new Date(Date.now() + startInSeconds * 1000).toISOString();
  return api(token, 'POST', '/liveBroadcasts?part=snippet,status,contentDetails', {
    snippet: {
      title: title || 'Live stream',
      scheduledStartTime: startTime,
      ...(description ? {description} : {}),
    },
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

// The user's upcoming scheduled broadcasts, newest-scheduled first — the
// "Schedules" list in the broadcast-details sheet, so a stream planned in
// YouTube Studio (with its own thumbnail/description/premiere card) can be
// used instead of creating a fresh broadcast.
export async function listUpcomingBroadcasts() {
  const token = await ensureToken();
  const json = await api(
    token,
    'GET',
    '/liveBroadcasts?part=snippet,status&broadcastStatus=upcoming&maxResults=10',
  );
  return (json.items || [])
    .map(b => ({
      id: b.id,
      title: b.snippet?.title || 'Untitled broadcast',
      // Pre-fills the details sheet when the broadcast is selected.
      description: b.snippet?.description || '',
      scheduledStartTime: b.snippet?.scheduledStartTime || null,
      privacy: b.status?.privacyStatus || 'public',
      thumbnailUrl: b.snippet?.thumbnails?.default?.url || null,
    }))
    .sort((a, b) => String(a.scheduledStartTime).localeCompare(String(b.scheduledStartTime)));
}

// Custom thumbnail for a broadcast (the broadcast id IS the video id). Raw
// media upload; requires the channel to be verified for custom thumbnails, so
// callers treat failure as non-fatal.
export async function setYouTubeThumbnail(videoId, uri) {
  const token = await ensureToken();
  const blob = await timed(fetch(uri).then(r => r.blob()), 'Reading thumbnail image');
  const res = await timed(
    fetch(
      `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}&uploadType=media`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': blob.type || 'image/jpeg',
        },
        body: blob,
      },
    ),
    'YouTube thumbnail upload',
    20_000,
  );
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    const reason = json?.error?.errors?.[0]?.reason;
    throw new Error(friendlyError(reason, 'Could not set the YouTube thumbnail.'));
  }
}

// Create a broadcast bound to an ingest stream and return the ingest details.
// `enableAutoStart` makes YouTube flip the broadcast to "live" as soon as it
// receives the encoder feed, so the user doesn't need a manual "start" step.
//
// ONE BROADCAST, ONE STREAM — the correctness constraint. An earlier build
// cached a single reusable stream key across go-lives to save a round trip;
// the price was that YouTube could route the feed to a previous still-live or
// stale upcoming broadcast bound to that same key, so the freshly-set
// title/description/privacy never appeared on the video viewers saw. A fresh
// single-use stream per broadcast makes that impossible, and costs nothing in
// latency: the stream insert runs IN PARALLEL with the broadcast insert (two
// round-trip times total: inserts ∥ → bind).
export async function createYouTubeBroadcast({
  title,
  description = '',
  privacy = 'public',
  height = 720,
  fps = 30,
  startInSeconds = 60,
  existingBroadcastId = null,
}) {
  const token = await ensureToken();
  const conn = await getConnection(PLATFORM);
  // Purge the legacy cached reusable stream if a previous build left one —
  // nothing must ever publish to a shared key again. Fire-and-forget.
  if (conn?.ytStream) {
    saveConnection(PLATFORM, {...conn, ytStream: undefined}).catch(() => {});
  }

  // "Schedules" path: bind a fresh ingest stream to a broadcast the user
  // already scheduled in YouTube Studio, and apply the operator's edits
  // (title/description/privacy) to it. The details sheet pre-fills from the
  // broadcast, so the field values ARE the operator's intent — send them.
  if (existingBroadcastId) {
    // Two parallel WAVES instead of five sequential round trips — this runs
    // under the GO LIVE press, so wall-clock is what matters.
    // Wave 1: create our ingest stream ∥ read the broadcast's current state.
    const [stream, cur] = await Promise.all([
      insertStream(token, title, height, fps),
      api(
        token,
        'GET',
        `/liveBroadcasts?part=snippet,status&id=${encodeURIComponent(existingBroadcastId)}`,
      ),
    ]);
    const item = cur.items?.[0];

    // Wave 2: bind ∥ metadata merge-update ∥ auto-start flags.
    //
    // The metadata update is a MERGE: a snippet/status PUT replaces the whole
    // part, so the current scheduledStartTime and made-for-kids declaration
    // are carried over or YouTube would reject/wipe them. It stays FATAL on
    // failure — silently keeping stale metadata is the exact bug this path
    // exists to fix. The auto-start flag update is best-effort (without it
    // the operator presses "Go live" in Studio once the feed shows up).
    await Promise.all([
      bind(token, existingBroadcastId, stream.id),
      item
        ? api(token, 'PUT', '/liveBroadcasts?part=snippet,status', {
            id: existingBroadcastId,
            snippet: {
              title: title || item.snippet?.title || 'Live stream',
              description: description ?? item.snippet?.description ?? '',
              scheduledStartTime: item.snippet?.scheduledStartTime,
            },
            status: {
              privacyStatus: privacy || item.status?.privacyStatus || 'public',
              selfDeclaredMadeForKids: item.status?.selfDeclaredMadeForKids ?? false,
            },
          })
        : Promise.resolve(),
      api(token, 'PUT', '/liveBroadcasts?part=contentDetails', {
        id: existingBroadcastId,
        contentDetails: {
          enableAutoStart: true,
          enableAutoStop: true,
          monitorStream: {enableMonitorStream: false},
        },
      }).catch(() => {}),
    ]);

    return {
      rtmpUrl: stream.rtmpUrl,
      watchUrl: `https://www.youtube.com/watch?v=${existingBroadcastId}`,
      broadcastId: existingBroadcastId,
      streamId: stream.id,
    };
  }

  const [stream, broadcast] = await Promise.all([
    insertStream(token, title, height, fps),
    insertBroadcast(token, title, privacy, startInSeconds, description),
  ]);
  await bind(token, broadcast.id, stream.id);

  return {
    rtmpUrl: stream.rtmpUrl,
    watchUrl: `https://www.youtube.com/watch?v=${broadcast.id}`,
    broadcastId: broadcast.id,
    streamId: stream.id,
  };
}
