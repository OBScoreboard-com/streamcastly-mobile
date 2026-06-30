import {supabase} from '../auth/supabase';

const BUCKET = 'media';

// RN's fetch(uri).blob() is unreliable (often a 0-byte Blob), so we decode the
// picker's base64 to bytes — the path Supabase recommends for RN. Mirrors
// templates/logos.js; kept separate so the Media Library owns the `media`
// bucket while the legacy team-logos path stays untouched.
function base64ToUint8Array(b64) {
  const clean = b64.includes(',') ? b64.split(',', 2)[1] : b64;
  const binary = global.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function extFromType(type) {
  if (!type) return 'png';
  if (type.includes('svg')) return 'svg';
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg';
  if (type.includes('webp')) return 'webp';
  return 'png';
}

/**
 * Upload one image to the `media` bucket under {userId}/{category}/{id}.{ext}.
 * Accepts the react-native-image-picker asset shape (base64 preferred; uri is a
 * fallback). Returns {path, url, mime, size} — the caller indexes it in the
 * `media` table via media/data.js#createMedia.
 */
export async function uploadMedia({category = 'crest', base64, uri, type}) {
  const {data: userResult} = await supabase.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) throw new Error('Not signed in. Sign in and try again.');

  const ext = extFromType(type);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${userId}/${category}/${id}.${ext}`;
  const mime = type || `image/${ext}`;

  let body;
  if (base64) {
    body = base64ToUint8Array(base64);
    if (body.length === 0) throw new Error('Selected image is empty — try a different file.');
  } else if (uri) {
    const res = await fetch(uri);
    body = await res.arrayBuffer();
    if (!body || body.byteLength === 0) {
      throw new Error('Could not read the selected image. Try picking it again.');
    }
  } else {
    throw new Error('No image data to upload.');
  }
  const size = body.length ?? body.byteLength ?? 0;

  const {error} = await supabase.storage.from(BUCKET).upload(path, body, {
    contentType: mime,
    upsert: false,
  });
  if (error) {
    const msg = error.message || String(error);
    if (msg.toLowerCase().includes('bucket not found')) {
      throw new Error('Storage bucket "media" does not exist. Run migration 0008 in the Supabase SQL editor.');
    }
    throw new Error(`Storage error: ${msg}`);
  }

  const {data: pub} = supabase.storage.from(BUCKET).getPublicUrl(path);
  return {path, url: pub.publicUrl, mime, size};
}

// Remove an object from the `media` bucket by its stored path. Best-effort.
export async function removeMediaObject(path) {
  if (!path) return;
  try {
    await supabase.storage.from(BUCKET).remove([path]);
  } catch {}
}

export const MEDIA_BUCKET = BUCKET;
