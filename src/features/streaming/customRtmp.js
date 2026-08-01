import {saveStreamKey, loadStreamKey, deleteStreamKey} from '../../utils/secureStorage';

// Custom RTMP destination persistence. The user-entered parts (server URL,
// optional key / display name / inline auth) are stored as JSON under their
// own Keychain entry so editors can re-open them, while the ASSEMBLED URL is
// stored under the plain 'custom' stream-key slot — that keeps every existing
// consumer (destination.inspectPlatform / resolveIngest, which do
// loadStreamKey → buildUrl passthrough) working on a plain string.

const PARTS_SLOT = 'custom-config';

// Assemble a Custom RTMP URL from its parts: optional inline auth
// (rtmp://user:pass@host…) and an optional key appended as a path segment.
export function assembleCustomUrl(url, key, user, pass) {
  let out = String(url || '').trim();
  if (!out) return '';
  if (user && pass) {
    out = out.replace(
      /^(rtmps?:\/\/)/i,
      (_m, scheme) => `${scheme}${encodeURIComponent(user)}:${encodeURIComponent(pass)}@`,
    );
  }
  if (String(key || '').trim()) {
    out = `${out.replace(/\/+$/, '')}/${String(key).trim()}`;
  }
  return out;
}

// Persist the parts + the assembled URL. An empty URL clears both entries.
export async function saveCustomRtmp({url, key, name, user, pass}) {
  const assembled = assembleCustomUrl(url, key, user, pass);
  if (!assembled) {
    await clearCustomRtmp();
    return;
  }
  await saveStreamKey('custom', assembled);
  await saveStreamKey(
    PARTS_SLOT,
    JSON.stringify({
      url: String(url || '').trim(),
      key: key || '',
      name: name || '',
      user: user || '',
      pass: pass || '',
    }),
  );
}

// The saved parts ({url, key, name, user, pass}) or null.
export async function loadCustomRtmp() {
  try {
    const raw = await loadStreamKey(PARTS_SLOT);
    if (!raw) return null;
    const parts = JSON.parse(raw);
    return parts && typeof parts === 'object' ? parts : null;
  } catch {
    return null;
  }
}

export async function clearCustomRtmp() {
  try {
    await deleteStreamKey('custom');
  } catch {}
  try {
    await deleteStreamKey(PARTS_SLOT);
  } catch {}
}
