import {supabase} from '../auth/supabase';

function rowToMatch(r) {
  if (!r) return null;
  return {
    id: r.id,
    templateId: r.template_id,
    teamA: r.team_a ?? '',
    teamB: r.team_b ?? '',
    finalScore: r.final_score ?? {},
    setHistory: r.set_history ?? [],
    winner: r.winner ?? null,
    goldenPoint: !!r.golden_point,
    durationSec: r.duration_sec ?? 0,
    streamedTo: r.streamed_to ?? null,
    endedAt: r.ended_at,
  };
}

export async function listMatches({limit = 100} = {}) {
  const {data, error} = await supabase
    .from('matches')
    .select('*')
    .order('ended_at', {ascending: false})
    .limit(limit);
  if (error) throw error;
  return (data || []).map(rowToMatch);
}

export async function saveMatch(match) {
  const {data: userResult} = await supabase.auth.getUser();
  const userId = userResult?.user?.id;
  if (!userId) throw new Error('Not signed in');
  const row = {
    user_id: userId,
    template_id: match.templateId ?? null,
    team_a: match.teamA ?? '',
    team_b: match.teamB ?? '',
    final_score: match.finalScore ?? {},
    set_history: match.setHistory ?? [],
    winner: match.winner ?? null,
    golden_point: !!match.goldenPoint,
    duration_sec: Math.max(0, match.durationSec | 0),
    streamed_to: match.streamedTo ?? null,
    ended_at: match.endedAt ?? new Date().toISOString(),
  };
  const {data, error} = await supabase.from('matches').insert(row).select().single();
  if (error) throw error;
  return rowToMatch(data);
}

export async function deleteMatch(id) {
  const {error} = await supabase.from('matches').delete().eq('id', id);
  if (error) throw error;
}
