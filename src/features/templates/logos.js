import {supabase} from '../auth/supabase';

const BUCKET = 'team-logos';

// React Native's fetch(uri).blob() is unreliable — it frequently returns a
// zero-byte Blob, which Supabase happily uploads as an empty file (or rejects
// with a confusing error). The Supabase docs themselves recommend base64 →
// ArrayBuffer for RN. We ask react-native-image-picker for base64 directly
// (includeBase64: true) and decode it here with atob, which RN polyfills.
function base64ToUint8Array(b64) {
  // Strip any data URL prefix if the caller forgot to.
  const clean = b64.includes(',') ? b64.split(',', 2)[1] : b64;
  const binary = global.atob(clean);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function extFromType(type) {
  if (!type) return 'png';
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg';
  if (type.includes('png')) return 'png';
  if (type.includes('webp')) return 'webp';
  return 'png';
}

// Uploads an image to the team-logos bucket under {user_id}/{uuid}.{ext}.
// Accepts EITHER:
//   { base64, type }  — preferred path (image picker called with includeBase64)
//   { uri, type }     — fallback; converts via fetch.arrayBuffer (RN 0.71+)
// Returns the public URL.
export async function uploadLogo({base64, uri, type}) {
  const {data: userResult} = await supabase.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) throw new Error('Not signed in. Sign in and try again.');

  const ext = extFromType(type);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${userId}/${id}.${ext}`;

  let body;
  if (base64) {
    body = base64ToUint8Array(base64);
    if (body.length === 0) {
      throw new Error('Selected image is empty — try a different photo.');
    }
  } else if (uri) {
    const res = await fetch(uri);
    body = await res.arrayBuffer();
    if (!body || body.byteLength === 0) {
      throw new Error('Could not read the selected image. Try picking it again.');
    }
  } else {
    throw new Error('No image data to upload.');
  }

  const {error} = await supabase.storage.from(BUCKET).upload(path, body, {
    contentType: type || `image/${ext}`,
    upsert: false,
  });
  if (error) {
    // Surface the most actionable failure modes verbatim — the generic
    // "Upload failed" alert hides this otherwise.
    const msg = error.message || String(error);
    if (msg.toLowerCase().includes('bucket not found')) {
      throw new Error(
        'Storage bucket "team-logos" does not exist. Run migration 0002 in the Supabase SQL editor.',
      );
    }
    throw new Error(`Storage error: ${msg}`);
  }

  const {data: pub} = supabase.storage.from(BUCKET).getPublicUrl(path);
  return pub.publicUrl;
}

// Best-effort delete — failures are swallowed because a dangling object is
// harmless (RLS still scopes it to the user, storage charges are negligible).
export async function deleteLogo(publicUrl) {
  if (!publicUrl) return;
  // Public URLs look like:
  //   https://<project>.supabase.co/storage/v1/object/public/team-logos/<path>
  const marker = `/object/public/${BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return;
  const path = publicUrl.slice(idx + marker.length);
  try {
    await supabase.storage.from(BUCKET).remove([path]);
  } catch {}
}

export const TEAM_LOGOS_BUCKET = BUCKET;
