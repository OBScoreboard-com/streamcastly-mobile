import {supabase} from '../auth/supabase';

// Reusable team library. Row shape the app sees (camelCase):
//   { id, name, nickname, sport, crestUrl, createdAt, updatedAt }
// Postgres columns are snake_case; map at the boundary (see templates/data.js).

function rowToTeam(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name ?? '',
    nickname: r.nickname ?? '',
    sport: r.sport ?? 'padel',
    crestUrl: r.crest_url ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function teamToRow(t) {
  return {
    name: (t.name ?? '').trim(),
    nickname: (t.nickname ?? '').trim(),
    sport: t.sport ?? 'padel',
    crest_url: t.crestUrl ?? null,
  };
}

export async function listTeams() {
  const {data, error} = await supabase
    .from('teams')
    .select('*')
    .order('updated_at', {ascending: false});
  if (error) throw error;
  return (data || []).map(rowToTeam);
}

export async function getTeam(id) {
  const {data, error} = await supabase.from('teams').select('*').eq('id', id).single();
  if (error) throw error;
  return rowToTeam(data);
}

export async function createTeam(team) {
  const {data: userResult} = await supabase.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) throw new Error('Not signed in');
  const {data, error} = await supabase
    .from('teams')
    .insert({...teamToRow(team), user_id: userId})
    .select()
    .single();
  if (error) throw error;
  return rowToTeam(data);
}

export async function updateTeam(id, team) {
  const {data, error} = await supabase
    .from('teams')
    .update(teamToRow(team))
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return rowToTeam(data);
}

export async function deleteTeam(id) {
  const {error} = await supabase.from('teams').delete().eq('id', id);
  if (error) throw error;
}

// Realtime subscription — see subscribeTemplates for the pattern.
export function subscribeTeams(onChange) {
  let cancelled = false;
  let channel = null;

  const refresh = async () => {
    try {
      const items = await listTeams();
      if (!cancelled) onChange(items);
    } catch {}
  };

  (async () => {
    const {data: userResult} = await supabase.auth.getUser();
    const userId = userResult?.user?.id;
    if (!userId || cancelled) return;

    channel = supabase
      .channel(`teams:${userId}`)
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table: 'teams', filter: `user_id=eq.${userId}`},
        () => { refresh(); },
      )
      .subscribe();
  })();

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
  };
}
