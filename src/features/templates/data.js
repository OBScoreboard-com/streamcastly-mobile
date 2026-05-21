import {supabase} from '../auth/supabase';

// Row shape (camelCase, what the app sees):
//   { id, name, teamA, teamB, scoreboardId, overlayPosition, goldenPoint, setsToWin,
//     teamALogoUrl, teamBLogoUrl, teamAColor, teamBColor,
//     streamPlatform, streamHandle, videoWidth, videoHeight, videoFps, videoBitrate,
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
    overlayPosition: r.overlay_position ?? 'bottom-left',
    goldenPoint: !!r.golden_point,
    setsToWin: r.sets_to_win ?? 2,
    teamALogoUrl: r.team_a_logo_url ?? null,
    teamBLogoUrl: r.team_b_logo_url ?? null,
    teamAColor: r.team_a_color ?? null,
    teamBColor: r.team_b_color ?? null,
    streamPlatform: r.stream_platform ?? null,
    streamHandle: r.stream_handle ?? null,
    videoWidth: r.video_width ?? null,
    videoHeight: r.video_height ?? null,
    videoFps: r.video_fps ?? null,
    videoBitrate: r.video_bitrate ?? null,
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
    overlay_position: t.overlayPosition ?? 'bottom-left',
    golden_point: !!t.goldenPoint,
    sets_to_win: t.setsToWin ?? 2,
    team_a_logo_url: t.teamALogoUrl ?? null,
    team_b_logo_url: t.teamBLogoUrl ?? null,
    team_a_color: t.teamAColor ?? null,
    team_b_color: t.teamBColor ?? null,
    stream_platform: t.streamPlatform ?? null,
    stream_handle: t.streamHandle ?? null,
    video_width: t.videoWidth ?? null,
    video_height: t.videoHeight ?? null,
    video_fps: t.videoFps ?? null,
    video_bitrate: t.videoBitrate ?? null,
  };
}

// Lightweight updater that only touches overlay-related columns. Used by the
// Preview screen when the user picks an overlay + position right before going
// live — we don't want to overwrite team-name/quality fields that may have
// drifted in the live setup form.
export async function updateTemplateOverlay(id, {scoreboardId, overlayPosition}) {
  const patch = {};
  if (scoreboardId !== undefined) patch.scoreboard_id = scoreboardId;
  if (overlayPosition !== undefined) patch.overlay_position = overlayPosition;
  if (Object.keys(patch).length === 0) return;
  const {error} = await supabase.from('templates').update(patch).eq('id', id);
  if (error) throw error;
}

export const OVERLAY_POSITIONS = [
  'top-left', 'top-center', 'top-right',
  'bottom-left', 'bottom-center', 'bottom-right',
];

export const DEFAULT_OVERLAY_POSITION = 'bottom-left';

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

// Realtime subscription — see notes on subscribeMatches in matches.js.
export function subscribeTemplates(onChange) {
  let cancelled = false;
  let channel = null;

  const refresh = async () => {
    try {
      const items = await listTemplates();
      if (!cancelled) onChange(items);
    } catch {}
  };

  (async () => {
    const {data: userResult} = await supabase.auth.getUser();
    const userId = userResult?.user?.id;
    if (!userId || cancelled) return;

    channel = supabase
      .channel(`templates:${userId}`)
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table: 'templates', filter: `user_id=eq.${userId}`},
        () => { refresh(); },
      )
      .subscribe();
  })();

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
  };
}
