/**
 * Streaming destinations. Scope: YouTube, Twitch, TikTok, and custom RTMP.
 *
 * To add a new destination, append one entry to PLATFORMS — no other file
 * needs to change.
 *
 * Fields:
 *   id            unique string used as keychain service suffix
 *   label         user-facing name in the platform picker
 *   color         accent color when selected (and the picker chip color)
 *   inputMode     'streamKey'  → user pastes a key, we build the full URL
 *                 'fullUrl'    → user pastes the entire rtmp:// URL
 *                 'urlPlusKey' → user pastes a server URL + a separate key
 *                                (we join them); Custom also adds name/auth
 *   keyRequired   (urlPlusKey only) the key field must be filled
 *   inputLabel    section header above the text input
 *   inputPlaceholder  placeholder text
 *   persistKey    if true, save the entered value to Keychain per-platform
 *   missingMessage  alert body shown when the input is empty on Go Live
 *   buildUrl(value) → final RTMP URL passed to the native module
 */
export const PLATFORMS = [
  {
    id: 'youtube',
    label: 'YouTube',
    color: '#FF0000',
    // Supports one-tap OAuth connect (auto-creates the broadcast via the
    // YouTube Data API). The manual stream-key path below remains as a fallback.
    oauth: 'youtube',
    inputMode: 'streamKey',
    inputLabel: 'STREAM KEY',
    inputPlaceholder: 'Paste your stream key here',
    persistKey: true,
    missingMessage: 'Please enter your YouTube stream key.',
    buildUrl: key => `rtmp://a.rtmp.youtube.com/live2/${key}`,
    // Optional channel handle for viewer-facing share link. YouTube exposes a
    // permanent /live URL on every channel that auto-redirects to whatever's
    // currently broadcasting. Leave the @ off — we prepend it.
    handleLabel: 'YOUTUBE CHANNEL HANDLE',
    handlePlaceholder: '@your-channel',
    buildWatchUrl: handle => {
      const h = String(handle || '').trim().replace(/^@/, '');
      return h ? `https://youtube.com/@${h}/live` : null;
    },
  },
  {
    id: 'twitch',
    label: 'Twitch',
    color: '#9146FF',
    // One-tap OAuth connect (reads the channel's stream key via Helix). The
    // manual stream-key path below remains as a fallback.
    oauth: 'twitch',
    inputMode: 'streamKey',
    inputLabel: 'STREAM KEY',
    inputPlaceholder: 'Paste your stream key here',
    persistKey: true,
    missingMessage: 'Please enter your Twitch stream key.',
    // Twitch's RTMP application is "app", not "live". (The OAuth path uses the
    // recommended regional ingest via twitchLive.twitchIngestUrl instead.)
    buildUrl: key => `rtmp://live.twitch.tv/app/${key}`,
    handleLabel: 'TWITCH USERNAME',
    handlePlaceholder: 'your_username',
    buildWatchUrl: handle => {
      const h = String(handle || '').trim().replace(/^@/, '');
      return h ? `https://twitch.tv/${h}` : null;
    },
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    color: '#010101',
    inputMode: 'fullUrl',
    inputLabel: 'TIKTOK RTMP URL',
    inputPlaceholder: 'rtmp://...',
    // The persisted "key" is the full session URL from TikTok Live Studio.
    // TikTok rotates it per session, but saving it lets Go Live list TikTok
    // as ready and lets the user re-check/replace it from Stream Destinations.
    persistKey: true,
    missingMessage:
      'TikTok requires you to provide the full RTMP URL from your TikTok Live Studio.',
    buildUrl: url => url,
    // TikTok live URLs are session-scoped — no stable share link exists.
    buildWatchUrl: () => null,
  },
  {
    id: 'custom',
    label: 'Custom RTMP',
    color: '#156289',
    inputMode: 'urlPlusKey',
    keyRequired: false,
    inputLabel: 'RTMP URL',
    inputPlaceholder: 'rtmp://...',
    // The persisted "key" is the ASSEMBLED URL (server + auth + key); the raw
    // parts live in their own Keychain slot — see customRtmp.js.
    persistKey: true,
    missingMessage: 'Please enter a custom RTMP URL.',
    // The screen assembles URL + key + auth before this runs.
    buildUrl: url => url,
    buildWatchUrl: () => null,
  },
];

export function getPlatform(id) {
  return PLATFORMS.find(p => p.id === id);
}

export function buildRtmpUrl(platformId, value) {
  const p = getPlatform(platformId);
  if (!p) throw new Error(`Unknown platform: ${platformId}`);
  return p.buildUrl(value);
}
