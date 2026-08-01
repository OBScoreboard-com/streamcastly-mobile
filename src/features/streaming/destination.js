// Destination resolution — "where does this broadcast publish, and is it ready?"
//
// This used to live inline in StreamSetupScreen.handleNext, which meant the
// only way to obtain an RTMP ingest was to walk the setup form. GoLiveScreen
// needs the same answer without the form (its whole point is that the viewfinder
// IS the setup), so the logic moved here and both screens call it.
//
// Two questions, deliberately separate:
//
//   isConfigured()      — cheap, offline. "Do we have credentials at all?"
//                         Runs on every focus of the Go Live tab, so it must
//                         not make a network call.
//   resolveIngest()     — expensive, online. "Give me the URL to publish to."
//                         Creates the YouTube broadcast / reads the Twitch key.
//                         Only runs when the user actually commits.
//
// Keeping them apart is what lets the Go Live screen say "YouTube — ready"
// instantly while deferring the API round-trip to the moment it's needed.

import {PLATFORMS, getPlatform} from './platforms';
import {getConnection} from './connections';
import {loadCustomRtmp} from './customRtmp';
import {loadStreamKey} from '../../utils/secureStorage';
import {
  createYouTubeBroadcast,
  setYouTubeThumbnail,
} from './youtubeLive';
import {
  getTwitchStreamKey,
  setTwitchChannel,
  twitchIngestUrl,
  watchUrlForTwitch,
} from './twitchLive';

// How a destination is authorised. 'oauth' can resolve its own ingest URL;
// 'key' has a stream key saved in the Keychain from a previous setup.
export const AUTH = {OAUTH: 'oauth', KEY: 'key'};

/**
 * Is this platform usable right now, without asking the user for anything?
 *
 * Checks BOTH credential stores. The original Go Live check only looked at
 * `getConnection`, which holds OAuth sessions — so a user who had pasted a
 * YouTube stream key into the setup form (the documented fallback path, and
 * the only path for anyone who doesn't want to grant OAuth scopes) was told
 * "No destination" despite being perfectly able to broadcast.
 *
 * @returns {Promise<null | {platform, auth, account}>}
 */
export async function inspectPlatform(platformId) {
  const platform = getPlatform(platformId);
  if (!platform) return null;

  if (platform.oauth) {
    const conn = await getConnection(platformId).catch(() => null);
    if (conn?.accessToken) {
      return {
        platform,
        auth: AUTH.OAUTH,
        account: conn.user
          ? {name: conn.user.displayName, login: conn.user.login, avatarUrl: conn.user.avatarUrl}
          : null,
      };
    }
  }

  if (platform.persistKey) {
    const key = await loadStreamKey(platformId).catch(() => null);
    if (key) {
      // A named Custom RTMP destination surfaces its display name where OAuth
      // platforms surface the account ("Club RTMP server" beats "Custom RTMP").
      let account = null;
      if (platformId === 'custom') {
        const parts = await loadCustomRtmp().catch(() => null);
        if (parts?.name) account = {name: parts.name};
      }
      return {platform, auth: AUTH.KEY, account};
    }
  }

  // TikTok and Custom RTMP also persist their full URL now (added in Stream
  // Destinations / onboarding), so they fall through the persistKey branch
  // above like everything else. Reaching here means nothing is saved.
  return null;
}

/**
 * Every destination the user could go live to right now, best first.
 *
 * `preferredId` (the Settings default) wins when it is among them; otherwise
 * the order of PLATFORMS decides. Returning the whole list rather than the
 * first hit is what lets the destination sheet show real choices instead of a
 * single row that only knows how to navigate away.
 */
export async function listReadyDestinations(preferredId) {
  const found = [];
  for (const def of PLATFORMS) {
    const hit = await inspectPlatform(def.id);
    if (hit) found.push(hit);
  }
  found.sort((a, b) => {
    if (a.platform.id === preferredId) return -1;
    if (b.platform.id === preferredId) return 1;
    return 0;
  });
  return found;
}

// How long the ingest resolution may take before we give up and let the user
// retry. Measured on device: a YouTube broadcast-create can simply hang (no
// response, no error) and without a bound the GO LIVE button sat on
// "PREPARING…" indefinitely with no way out. 25s is far beyond any healthy
// round-trip and short enough that a stuck operator gets an actionable error
// instead of a spinner.
const INGEST_TIMEOUT_MS = 25_000;

/**
 * Turn a chosen destination into a live ingest URL.
 *
 * This is the network step. YouTube creates a broadcast (and gives us a watch
 * URL back); Twitch reads the channel key and optionally sets the title; the
 * key path just builds the URL from the stored secret.
 *
 * Throws with a user-presentable message — callers surface it in a dialog and
 * stay put rather than navigating into a broadcast that cannot connect. A
 * hung network call throws too (see INGEST_TIMEOUT_MS); the timeout lives
 * here rather than in each caller so no entry point can reintroduce an
 * unbounded "PREPARING…".
 *
 * @returns {Promise<{rtmpUrl: string, watchUrl: string|null}>}
 */
export async function resolveIngest(opts) {
  let timer;
  try {
    return await Promise.race([
      resolveIngestInner(opts),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                'Preparing the broadcast is taking too long. Check your connection and try again.',
              ),
            ),
          INGEST_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// ── Pipelined go-live ────────────────────────────────────────────────────
//
// The GO LIVE press used to sit on "PREPARING…" for the full ingest
// resolution (YouTube broadcast create ≈ several network round trips) before
// navigating. Instead, beginIngest() kicks the resolution off and the app
// navigates IMMEDIATELY; the live screen runs its orientation notice + 3-2-1
// ceremony while the network work completes underneath, then collects the
// result with takePendingIngest(). Perceived latency collapses to the
// ceremony the operator was going to watch anyway.
//
// The promise is stored module-side (not in route params) because navigation
// state must stay serializable.
let pendingIngestPromise = null;

export function beginIngest(opts) {
  const promise = resolveIngest(opts);
  // Consumers re-await; this guard just silences the unhandled-rejection
  // warning if the live screen unmounts before collecting.
  promise.catch(() => {});
  pendingIngestPromise = promise;
  return promise;
}

export function takePendingIngest() {
  const p = pendingIngestPromise;
  pendingIngestPromise = null;
  return p;
}

async function resolveIngestInner({
  platformId,
  auth,
  title,
  description = '',
  privacy = 'public',
  existingBroadcastId = null,
  thumbnailUri = null,
  height = 720,
  fps = 30,
}) {
  const platform = getPlatform(platformId);
  if (!platform) throw new Error(`Unknown destination: ${platformId}`);

  if (auth === AUTH.OAUTH) {
    if (platform.oauth === 'youtube') {
      const res = await createYouTubeBroadcast({
        title,
        description,
        privacy,
        height,
        fps,
        existingBroadcastId,
      });
      // Thumbnail is decorative and SLOW (an image upload on a phone uplink) —
      // fire-and-forget so it never delays going live, and a failed upload
      // (unverified channel, bad image) never costs the broadcast.
      if (thumbnailUri) {
        setYouTubeThumbnail(res.broadcastId, thumbnailUri).catch(e => {
          console.warn('YouTube thumbnail not applied:', e?.message);
        });
      }
      return {rtmpUrl: res.rtmpUrl, watchUrl: res.watchUrl};
    }
    if (platform.oauth === 'twitch') {
      await setTwitchChannel({title});
      const key = await getTwitchStreamKey();
      const conn = await getConnection(platformId).catch(() => null);
      return {
        rtmpUrl: await twitchIngestUrl(key),
        watchUrl: conn?.user?.login ? watchUrlForTwitch(conn.user.login) : null,
      };
    }
    throw new Error(`No OAuth handler for ${platform.label}`);
  }

  const key = await loadStreamKey(platformId);
  if (!key) throw new Error(platform.missingMessage);
  return {rtmpUrl: platform.buildUrl(key), watchUrl: null};
}
