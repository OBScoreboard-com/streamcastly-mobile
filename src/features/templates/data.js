import {supabase} from '../auth/supabase';
import {DEFAULT_TEMPLATE_ID, migrateScoreboardId} from '../../components/scoreboards';
import {migrateOverlayStack} from '../../components/overlays/catalog';

// Row shape (camelCase, what the app sees):
//   { id, name, status, description, overlays, scoringConfig,
//     teamA, teamB, scoreboardId, overlayPosition, goldenPoint, setsToWin,
//     teamALogoUrl, teamBLogoUrl, teamAColor, teamBColor,
//     streamPlatform, streamHandle, videoWidth, videoHeight, videoFps, videoBitrate,
//     createdAt, updatedAt }
//
// `overlays` is the overlay STACK (0007): an array of instances
//   { instanceId, catalogId, category, position, theme, visible, fields }.
// `scoringConfig` is sport-driven scoring. The legacy scoreboardId /
// overlayPosition / goldenPoint / setsToWin columns are kept and mirrored.
//
// Postgres columns are snake_case; map at the boundary.

function rowToTemplate(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    status: r.status ?? 'draft',
    description: r.description ?? '',
    streamType: r.stream_type ?? 'sports',
    sport: r.sport ?? (r.stream_type === 'common' ? null : 'padel'),
    commonConfig: r.common_config ?? {},
    // Overlay STACK (0007). Falls back to a one-element stack synthesised from
    // the legacy single-scoreboard columns if the row predates the backfill.
    // Both branches go through migrateOverlayStack: ids retired when the
    // library moved to the web's graphics are rewritten to their replacement,
    // because a layer whose catalog item is missing is skipped silently by the
    // compositor rather than reported.
    overlays: migrateOverlayStack(
      Array.isArray(r.overlays) && r.overlays.length
      ? r.overlays
      : r.scoreboard_id
      ? [{
          instanceId: `${r.scoreboard_id}-legacy`,
          catalogId: migrateScoreboardId(r.scoreboard_id, r.sport),
          category: 'scoreboard',
          position: r.overlay_position ?? 'bottom-left',
          theme: null,
          visible: true,
          fields: {},
        }]
      : [],
    ),
    scoringConfig: r.scoring_config ?? {
      goldenPoint: !!r.golden_point,
      setsToWin: r.sets_to_win ?? 2,
    },
    sponsorLogos: r.sponsor_logos ?? [],
    flagA: r.flag_a ?? null,
    flagB: r.flag_b ?? null,
    seedA: r.seed_a ?? null,
    seedB: r.seed_b ?? null,
    teamA: r.team_a ?? '',
    teamB: r.team_b ?? '',
    // Legacy path (pre-stack rows and the mirrored column) — remapped for the
    // same reason as the stack above.
    scoreboardId: r.scoreboard_id
      ? migrateScoreboardId(r.scoreboard_id, r.sport)
      : r.scoreboard_id,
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
    lastStreamedAt: r.last_streamed_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// camelCase key → column(s), with the same coercions templateToRow applies.
// Drives PARTIAL updates: only keys actually present on a patch are written,
// so a caller can never clobber columns owned by another screen (e.g. the
// editor renaming a template must not reset `overlays`, `status` or
// `scoring_config` it never touched).
const PATCH_COLUMNS = {
  name: v => ({name: v ?? ''}),
  status: v => ({status: v ?? 'draft'}),
  description: v => ({description: v ?? null}),
  streamType: v => ({stream_type: v ?? 'sports'}),
  sport: v => ({sport: v ?? null}),
  commonConfig: v => ({common_config: v ?? {}}),
  overlays: v => ({overlays: v ?? []}),
  scoringConfig: v => ({scoring_config: v ?? {}}),
  sponsorLogos: v => ({sponsor_logos: v ?? []}),
  flagA: v => ({flag_a: v ?? null}),
  flagB: v => ({flag_b: v ?? null}),
  seedA: v => ({seed_a: v ?? null}),
  seedB: v => ({seed_b: v ?? null}),
  teamA: v => ({team_a: v ?? ''}),
  teamB: v => ({team_b: v ?? ''}),
  scoreboardId: v => ({scoreboard_id: v ?? DEFAULT_TEMPLATE_ID}),
  overlayPosition: v => ({overlay_position: v ?? 'bottom-left'}),
  goldenPoint: v => ({golden_point: !!v}),
  setsToWin: v => ({sets_to_win: v ?? 2}),
  teamALogoUrl: v => ({team_a_logo_url: v ?? null}),
  teamBLogoUrl: v => ({team_b_logo_url: v ?? null}),
  teamAColor: v => ({team_a_color: v ?? null}),
  teamBColor: v => ({team_b_color: v ?? null}),
  streamPlatform: v => ({stream_platform: v ?? null}),
  streamHandle: v => ({stream_handle: v ?? null}),
  videoWidth: v => ({video_width: v ?? null}),
  videoHeight: v => ({video_height: v ?? null}),
  videoFps: v => ({video_fps: v ?? null}),
  videoBitrate: v => ({video_bitrate: v ?? null}),
  lastStreamedAt: v => ({last_streamed_at: v ?? null}),
};

export function templatePatchToRow(patch) {
  const row = {};
  for (const key of Object.keys(PATCH_COLUMNS)) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) {
      Object.assign(row, PATCH_COLUMNS[key](patch[key]));
    }
  }
  return row;
}

function templateToRow(t) {
  return {
    name: t.name ?? '',
    status: t.status ?? 'draft',
    description: t.description ?? null,
    stream_type: t.streamType ?? 'sports',
    sport: t.sport ?? (t.streamType === 'common' ? null : 'padel'),
    common_config: t.commonConfig ?? {},
    overlays: t.overlays ?? [],
    scoring_config: t.scoringConfig ?? {},
    sponsor_logos: t.sponsorLogos ?? [],
    flag_a: t.flagA ?? null,
    flag_b: t.flagB ?? null,
    seed_a: t.seedA ?? null,
    seed_b: t.seedB ?? null,
    team_a: t.teamA ?? '',
    team_b: t.teamB ?? '',
    scoreboard_id: t.scoreboardId ?? DEFAULT_TEMPLATE_ID,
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

// Focused setter for the stream lifecycle status ('draft' | 'live' | 'previous'),
// used by StreamScreen on go-live / stop so the Home tabs + badges reflect reality.
// Patches only the `status` column (unlike updateTemplate, which rewrites the
// whole row). Best-effort: a failed write must never block the stream, so callers
// swallow errors — we still throw here so a caller can log if it wants.
export async function setTemplateStatus(id, status) {
  if (!id || !['draft', 'live', 'previous'].includes(status)) return;
  // Going live also stamps last_streamed_at so Home can show "Last streamed …".
  const patch = status === 'live'
    ? {status, last_streamed_at: new Date().toISOString()}
    : {status};
  const {error} = await supabase.from('templates').update(patch).eq('id', id);
  if (error) throw error;
}

// Focused setter for the team flags (Media Library urls or emoji strings), so
// the Stream Detail hub and the live screen can update flags without rewriting
// the whole row. Pass only the side(s) you're changing; '' clears a flag.
export async function setTemplateFlags(id, {flagA, flagB}) {
  if (!id) return;
  const patch = {};
  if (flagA !== undefined) patch.flag_a = flagA || null;
  if (flagB !== undefined) patch.flag_b = flagB || null;
  if (Object.keys(patch).length === 0) return;
  const {error} = await supabase.from('templates').update(patch).eq('id', id);
  if (error) throw error;
}

// Focused setter for the team names, so the live screen can rename players
// mid-broadcast without rewriting the whole row. Pass only the side(s) you're
// changing.
export async function setTemplateTeams(id, {teamA, teamB}) {
  if (!id) return;
  const patch = {};
  if (teamA !== undefined) patch.team_a = teamA || '';
  if (teamB !== undefined) patch.team_b = teamB || '';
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

// PARTIAL update — only columns for keys present on `patch` are written.
export async function updateTemplate(id, patch) {
  const row = templatePatchToRow(patch);
  if (!Object.keys(row).length) return getTemplate(id);
  const {data, error} = await supabase
    .from('templates')
    .update(row)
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
