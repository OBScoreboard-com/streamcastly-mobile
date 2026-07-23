// Account deletion — required by App Store Guideline 5.1.1(v) for any app that
// supports account creation.
//
// Deleting an auth user needs the service_role key, which must never ship in
// the app, so the client calls this function with its own JWT. We verify the
// caller, wipe their rows, then delete the auth user itself.
//
// DEPLOY:
//   supabase functions deploy delete-account
// (JWT verification stays ON — only a signed-in user may delete themselves.)
//
// Storage note: media files live under a per-user folder in the `media` bucket;
// we remove those objects too so nothing is orphaned.

import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {...CORS, 'Content-Type': 'application/json'},
  });

// Tables owned by the user, deleted before the auth row. Order matters only if
// you add FKs between them later.
const USER_TABLES = ['templates', 'teams', 'matches', 'media'];
const MEDIA_BUCKET = 'media';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', {headers: CORS});
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return json({error: 'Missing authorization'}, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(url, serviceKey, {auth: {persistSession: false}});

  // Identify the caller from their own JWT — never trust a body-supplied id.
  const {data: userData, error: userErr} = await admin.auth.getUser(token);
  const user = userData?.user;
  if (userErr || !user) return json({error: 'Invalid session'}, 401);

  try {
    // 1. Storage objects under the user's folder.
    const {data: files} = await admin.storage.from(MEDIA_BUCKET).list(user.id, {limit: 1000});
    if (files?.length) {
      await admin.storage
        .from(MEDIA_BUCKET)
        .remove(files.map(f => `${user.id}/${f.name}`));
    }

    // 2. Owned rows. A missing table is not fatal — the account must still go.
    for (const table of USER_TABLES) {
      const {error} = await admin.from(table).delete().eq('user_id', user.id);
      if (error && !/does not exist/i.test(error.message)) {
        console.error(`delete-account: ${table} failed`, error.message);
      }
    }

    // 3. The auth user itself. This is the point of no return.
    const {error: delErr} = await admin.auth.admin.deleteUser(user.id);
    if (delErr) return json({error: delErr.message}, 500);

    return json({ok: true});
  } catch (e) {
    console.error('delete-account failed', e);
    return json({error: e instanceof Error ? e.message : 'Deletion failed'}, 500);
  }
});
