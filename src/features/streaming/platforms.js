/**
 * Streaming destinations.
 *
 * To add a new destination (e.g. Facebook Live, Kick), append one entry
 * to PLATFORMS — no other file needs to change.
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
    inputMode: 'streamKey',
    inputLabel: 'STREAM KEY',
    inputPlaceholder: 'Paste your stream key here',
    persistKey: true,
    missingMessage: 'Please enter your Twitch stream key.',
    buildUrl: key => `rtmp://live.twitch.tv/live/${key}`,
    handleLabel: 'TWITCH USERNAME',
    handlePlaceholder: 'your_username',
    buildWatchUrl: handle => {
      const h = String(handle || '').trim().replace(/^@/, '');
      return h ? `https://twitch.tv/${h}` : null;
    },
  },
  {
    id: 'facebook',
    label: 'Facebook',
    color: '#1877F2',
    inputMode: 'streamKey',
    inputLabel: 'STREAM KEY',
    inputPlaceholder: 'Paste your Facebook Live stream key',
    persistKey: true,
    missingMessage: 'Please enter your Facebook Live stream key.',
    // Facebook Live's persistent ingest (rtmps/TLS on 443).
    buildUrl: key => `rtmps://live-api-s.facebook.com:443/rtmp/${key}`,
    handleLabel: 'FACEBOOK PAGE',
    handlePlaceholder: 'your-page-name',
    buildWatchUrl: handle => {
      const h = String(handle || '').trim().replace(/^@/, '');
      return h ? `https://facebook.com/${h}` : null;
    },
  },
  {
    id: 'kick',
    label: 'Kick',
    color: '#53FC18',
    // Kick gives a per-broadcaster ingest URL plus a separate stream key, so
    // we can't bake the URL in — the user pastes both.
    inputMode: 'urlPlusKey',
    keyRequired: true,
    inputLabel: 'SERVER URL',
    inputPlaceholder: 'rtmps://…contribute.live-video.net/app',
    persistKey: false,
    missingMessage:
      'Enter your Kick server URL and stream key (Kick → Settings → Stream).',
    // The screen joins URL + key before this runs, so it's an identity here.
    buildUrl: url => url,
    buildWatchUrl: () => null,
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    color: '#010101',
    inputMode: 'fullUrl',
    inputLabel: 'TIKTOK RTMP URL',
    inputPlaceholder: 'rtmp://...',
    persistKey: false,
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
    persistKey: false,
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
