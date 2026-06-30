import {supabase} from '../auth/supabase';
import {uploadMedia, removeMediaObject} from './upload';

// Owns the `media` table (centralized asset library). One row per uploaded
// image, categorized so editors can pick the right kind. See 0008_media.sql.

export const MEDIA_CATEGORIES = [
  {id: 'crest', label: 'Crests', singular: 'Crest'},
  {id: 'sponsor', label: 'Sponsors', singular: 'Sponsor'},
  {id: 'flag', label: 'Flags', singular: 'Flag'},
  {id: 'player', label: 'Player Photos', singular: 'Player Photo'},
];

function rowToMedia(r) {
  return {
    id: r.id,
    category: r.category,
    name: r.name ?? '',
    path: r.path,
    url: r.url,
    mime: r.mime ?? null,
    sizeBytes: r.size_bytes ?? 0,
    createdAt: r.created_at,
  };
}

// List the user's media, newest first. Optionally filter by category.
export async function listMedia(category = null) {
  let q = supabase.from('media').select('*').order('created_at', {ascending: false});
  if (category) q = q.eq('category', category);
  const {data, error} = await q;
  if (error) throw error;
  return (data ?? []).map(rowToMedia);
}

// Upload an image (picker asset) into the bucket AND index it in the table.
// Returns the new media row. `name` defaults to the original filename.
export async function createMedia({category = 'crest', name, base64, uri, type}) {
  const {data: userResult} = await supabase.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) throw new Error('Not signed in. Sign in and try again.');

  const {path, url, mime, size} = await uploadMedia({category, base64, uri, type});

  const {data, error} = await supabase
    .from('media')
    .insert({
      user_id: userId,
      category,
      name: (name || path.split('/').pop() || 'image').slice(0, 120),
      path,
      url,
      mime,
      size_bytes: size,
    })
    .select('*')
    .single();
  if (error) {
    // The object uploaded but the row didn't — don't leave an orphan.
    removeMediaObject(path);
    throw error;
  }
  return rowToMedia(data);
}

// Delete the row and its storage object (best-effort on the object).
export async function deleteMedia(item) {
  if (!item?.id) return;
  const {error} = await supabase.from('media').delete().eq('id', item.id);
  if (error) throw error;
  removeMediaObject(item.path);
}

// Aggregate usage for the library header: total + per-category counts/bytes.
export function mediaUsage(items) {
  const usage = {total: {count: 0, bytes: 0}};
  for (const c of MEDIA_CATEGORIES) usage[c.id] = {count: 0, bytes: 0};
  for (const m of items) {
    usage.total.count += 1;
    usage.total.bytes += m.sizeBytes || 0;
    if (usage[m.category]) {
      usage[m.category].count += 1;
      usage[m.category].bytes += m.sizeBytes || 0;
    }
  }
  return usage;
}

// Realtime subscription — mirrors subscribeTeams.
export function subscribeMedia(onChange) {
  let cancelled = false;
  let channel = null;

  const refresh = async () => {
    try {
      const items = await listMedia();
      if (!cancelled) onChange(items);
    } catch {}
  };

  (async () => {
    const {data: userResult} = await supabase.auth.getUser();
    const userId = userResult?.user?.id;
    if (!userId || cancelled) return;
    refresh();
    channel = supabase
      .channel(`media:${userId}`)
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table: 'media', filter: `user_id=eq.${userId}`},
        () => { refresh(); },
      )
      .subscribe();
  })();

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
  };
}

// Build a downscaled thumbnail URL via Supabase's image-transform endpoint
// (render/image/public/...?width=). Falls back to the original URL for SVGs
// (not transformable) and non-Supabase URLs. NOTE: image transforms require the
// feature to be enabled on the project — MediaThumb retries the original URL
// onError, so this stays safe even when transforms are off.
const PUBLIC_MARKER = '/storage/v1/object/public/';
export function thumbUrl(url, width = 240) {
  if (!url || typeof url !== 'string') return url;
  if (/\.svg(\?|$)/i.test(url)) return url;
  const i = url.indexOf(PUBLIC_MARKER);
  if (i === -1) return url;
  const base = url.slice(0, i);
  const rest = url.slice(i + PUBLIC_MARKER.length);
  return `${base}/storage/v1/render/image/public/${rest}?width=${Math.round(width)}&quality=70`;
}

// Pad a list to a whole number of `cols` rows with spacer items, so FlatList
// numColumns grids keep uniform tile widths on a partial last row.
export function padGrid(items, cols) {
  const rem = items.length % cols;
  if (rem === 0) return items;
  const out = items.slice();
  for (let i = 0; i < cols - rem; i++) out.push({id: `__spacer_${i}__`, spacer: true});
  return out;
}

// Human-readable byte size for the UI (matches the "25.7 KB" style).
export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const n = bytes / Math.pow(1024, i);
  return `${i === 0 ? n : n.toFixed(1)} ${units[i]}`;
}
