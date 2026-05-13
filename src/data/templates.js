import {supabase} from '../auth/supabase';

// Row shape (camelCase, what the app sees):
//   { id, name, teamA, teamB, scoreboardId, goldenPoint, setsToWin,
//     createdAt, updatedAt }
//
// Postgres columns are snake_case; map at the boundary.

function rowToTemplate(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    teamA: r.team_a ?? '',
    teamB: r.team_b ?? '',
    scoreboardId: r.scoreboard_id,
    goldenPoint: !!r.golden_point,
    setsToWin: r.sets_to_win ?? 2,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function templateToRow(t) {
  return {
    name: t.name ?? '',
    team_a: t.teamA ?? '',
    team_b: t.teamB ?? '',
    scoreboard_id: t.scoreboardId ?? 'classic-dark',
    golden_point: !!t.goldenPoint,
    sets_to_win: t.setsToWin ?? 2,
  };
}

export async function listTemplates() {
  const {data, error} = await supabase
    .from('templates')
    .select('*')
    .order('updated_at', {ascending: false});
  if (error) throw error;
  return (data || []).map(rowToTemplate);
}

export async function getTemplate(id) {
  const {data, error} = await supabase.from('templates').select('*').eq('id', id).single();
  if (error) throw error;
  return rowToTemplate(data);
}

export async function createTemplate(template) {
  const {data: userResult} = await supabase.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) throw new Error('Not signed in');
  const {data, error} = await supabase
    .from('templates')
    .insert({...templateToRow(template), user_id: userId})
    .select()
    .single();
  if (error) throw error;
  return rowToTemplate(data);
}

export async function updateTemplate(id, template) {
  const {data, error} = await supabase
    .from('templates')
    .update(templateToRow(template))
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return rowToTemplate(data);
}

export async function deleteTemplate(id) {
  const {error} = await supabase.from('templates').delete().eq('id', id);
  if (error) throw error;
}
