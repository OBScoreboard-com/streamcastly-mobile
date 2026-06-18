// Twitch OAuth helper — the HTTPS redirect Twitch requires (custom app schemes
// are rejected by Twitch) AND the secret-holding token exchanger.
//
// Twitch only accepts HTTPS redirect URIs, so this function's own URL is the
// registered redirect. Two roles, routed by HTTP method:
//
//   GET   ← Twitch redirects the browser here with ?code&state (or ?error).
//           We 302-bounce to the app's custom scheme so the in-app auth
//           session can capture the code:  padelscoreboard://twitch-auth?…
//
//   POST  ← The app exchanges/refreshes tokens here (so the client secret
//           never ships in the app):
//             { action: 'exchange', code, redirect_uri }
//             { action: 'refresh',  refresh_token }
//
// DEPLOY (free tier, no Docker):
//   supabase secrets set TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=…
//   supabase functions deploy twitch-oauth --no-verify-jwt
// (--no-verify-jwt because Twitch's browser redirect can't send a Supabase JWT.)

const APP_REDIRECT = 'padelscoreboard://twitch-auth';
const TWITCH_TOKEN_URL = 'https://id.twitch.tv/oauth2/token';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {...CORS, 'Content-Type': 'application/json'},
  });

function bounce(params: URLSearchParams): Response {
  // Forward only the fields the app needs; drop everything else.
  const out = new URLSearchParams();
  for (const k of ['code', 'state', 'error', 'error_description']) {
    const v = params.get(k);
    if (v) out.set(k, v);
  }
  return new Response(null, {
    status: 302,
    headers: {Location: `${APP_REDIRECT}?${out.toString()}`},
  });
}

async function twitchToken(form: Record<string, string>): Promise<Response> {
  const clientId = Deno.env.get('TWITCH_CLIENT_ID');
  const clientSecret = Deno.env.get('TWITCH_CLIENT_SECRET');
  if (!clientId || !clientSecret) {
    return json({error: 'server_misconfigured', error_description: 'Twitch secrets not set.'}, 500);
  }
  const res = await fetch(TWITCH_TOKEN_URL, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({client_id: clientId, client_secret: clientSecret, ...form}),
  });
  const data = await res.json().catch(() => ({}));
  return json(data, res.ok ? 200 : res.status);
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: CORS});

  // Twitch redirect → bounce into the app.
  if (req.method === 'GET') {
    return bounce(new URL(req.url).searchParams);
  }

  if (req.method === 'POST') {
    let body: Record<string, string>;
    try {
      body = await req.json();
    } catch {
      return json({error: 'bad_request', error_description: 'Invalid JSON body.'}, 400);
    }

    if (body.action === 'exchange') {
      if (!body.code || !body.redirect_uri) {
        return json({error: 'bad_request', error_description: 'Missing code or redirect_uri.'}, 400);
      }
      return twitchToken({
        grant_type: 'authorization_code',
        code: body.code,
        redirect_uri: body.redirect_uri,
      });
    }

    if (body.action === 'refresh') {
      if (!body.refresh_token) {
        return json({error: 'bad_request', error_description: 'Missing refresh_token.'}, 400);
      }
      return twitchToken({grant_type: 'refresh_token', refresh_token: body.refresh_token});
    }

    return json({error: 'bad_request', error_description: 'Unknown action.'}, 400);
  }

  return json({error: 'method_not_allowed'}, 405);
});
