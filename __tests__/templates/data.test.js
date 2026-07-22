import {templatePatchToRow} from '../../src/features/templates/data';

jest.mock('../../src/features/auth/supabase', () => ({supabase: {}}));

// Regression guard for the overlay-wipe bug: updateTemplate must only write
// columns for keys the caller actually passed, never defaults for the rest.
describe('templatePatchToRow (partial updates)', () => {
  test('maps only the keys present on the patch', () => {
    expect(templatePatchToRow({name: 'Club night'})).toEqual({name: 'Club night'});
  });

  test('never invents defaults for untouched columns', () => {
    const row = templatePatchToRow({teamA: 'Alcaraz', teamB: 'Sinner'});
    expect(row).toEqual({team_a: 'Alcaraz', team_b: 'Sinner'});
    expect(row).not.toHaveProperty('overlays');
    expect(row).not.toHaveProperty('status');
    expect(row).not.toHaveProperty('scoring_config');
    expect(row).not.toHaveProperty('scoreboard_id');
  });

  test('explicitly passed fields are written, including falsy values', () => {
    const row = templatePatchToRow({
      overlays: [],
      goldenPoint: false,
      description: null,
      teamAColor: null,
    });
    expect(row).toEqual({
      overlays: [],
      golden_point: false,
      description: null,
      team_a_color: null,
    });
  });

  test('full patches map every column (StreamDetail spread-save path)', () => {
    const row = templatePatchToRow({
      name: 'x',
      status: 'live',
      description: 'd',
      streamType: 'sports',
      sport: 'tennis',
      commonConfig: {},
      overlays: [{instanceId: 'i1', catalogId: 'blue-whale', category: 'scoreboard'}],
      scoringConfig: {goldenPoint: true, setsToWin: 3},
      sponsorLogos: [],
      flagA: null,
      flagB: null,
      seedA: '1',
      seedB: '2',
      teamA: 'A',
      teamB: 'B',
      scoreboardId: 'broadcast-pro-dark',
      overlayPosition: 'bottom-left',
      goldenPoint: true,
      setsToWin: 3,
      teamALogoUrl: null,
      teamBLogoUrl: null,
      teamAColor: '#FF0000',
      teamBColor: '#0000FF',
      streamPlatform: 'youtube',
      streamHandle: 'h',
      videoWidth: 1280,
      videoHeight: 720,
      videoFps: 30,
      videoBitrate: 2500000,
    });
    expect(row.status).toBe('live');
    expect(row.overlays).toHaveLength(1);
    expect(row.scoring_config).toEqual({goldenPoint: true, setsToWin: 3});
    expect(row.sets_to_win).toBe(3);
    expect(Object.keys(row)).toHaveLength(29);
  });

  test('unknown keys (id, createdAt, …) are ignored', () => {
    expect(templatePatchToRow({id: 'abc', createdAt: 'now', updatedAt: 'now'})).toEqual({});
  });

  test('an empty patch produces an empty row (updateTemplate becomes a no-op read)', () => {
    expect(templatePatchToRow({})).toEqual({});
  });
});
