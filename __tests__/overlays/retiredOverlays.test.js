import {
  getCatalogItem,
  migrateOverlayStack,
  LEGACY_OVERLAY_IDS,
} from '../../src/components/overlays/catalog';
import {
  TEMPLATES,
  DEFAULT_TEMPLATE_ID,
  migrateScoreboardId,
  LEGACY_SCOREBOARD_IDS,
} from '../../src/components/scoreboards';
import {SPORTS} from '../../src/features/streaming/scoring';

/**
 * The library moved from this app's own graphics to the web's real ones. The
 * failure mode being guarded is SILENT: OverlayStackCanvas skips a layer whose
 * catalog item is missing, so a saved stream would just quietly lose it.
 */
const SPORT_IDS = ['padel', 'tennis', 'badminton', 'pickleball', 'tabletennis'];

describe('the retired overlays are really gone', () => {
  test('none of the eight Figma graphics is still in the catalog', () => {
    for (const id of Object.keys(LEGACY_OVERLAY_IDS)) {
      expect(getCatalogItem(id)).toBeFalsy();
    }
  });

  test('no broadcast-pro board is still offered', () => {
    expect(TEMPLATES.filter(t => t.id.startsWith('broadcast-pro-'))).toEqual([]);
  });
});

describe('every replacement actually exists', () => {
  test.each(Object.entries(LEGACY_OVERLAY_IDS))('%s -> %s', (_from, to) => {
    expect(getCatalogItem(to)).toBeTruthy();
  });

  test.each(Object.entries(LEGACY_SCOREBOARD_IDS))('%s board map', (_from, map) => {
    for (const id of Object.values(map)) {
      expect(TEMPLATES.find(t => t.id === id)).toBeTruthy();
    }
  });
});

describe('defaults point at boards that exist and suit the sport', () => {
  test('DEFAULT_TEMPLATE_ID is a real board', () => {
    expect(TEMPLATES.find(t => t.id === DEFAULT_TEMPLATE_ID)).toBeTruthy();
  });

  test.each(SPORT_IDS)('%s default board exists and is tagged for it', sport => {
    const board = TEMPLATES.find(t => t.id === SPORTS[sport].defaultScoreboardId);
    expect(board).toBeTruthy();
    expect(board.sports).toContain(sport);
  });

  test('every sport still has at least one board to choose from', () => {
    for (const sport of SPORT_IDS) {
      expect(TEMPLATES.filter(t => t.sports.includes(sport)).length).toBeGreaterThan(0);
    }
  });
});

describe('migrateScoreboardId', () => {
  test('an active id is returned untouched', () => {
    expect(migrateScoreboardId('snow-blue-tier', 'padel')).toBe('snow-blue-tier');
  });

  test('a retired board resolves to one tagged for that sport', () => {
    for (const legacy of Object.keys(LEGACY_SCOREBOARD_IDS)) {
      for (const sport of SPORT_IDS) {
        const id = migrateScoreboardId(legacy, sport);
        const board = TEMPLATES.find(t => t.id === id);
        expect(board).toBeTruthy();
        expect(board.sports).toContain(sport);
      }
    }
  });

  test('an unknown sport still yields a real board', () => {
    const id = migrateScoreboardId('broadcast-pro-dark', undefined);
    expect(TEMPLATES.find(t => t.id === id)).toBeTruthy();
  });
});

describe('migrateOverlayStack', () => {
  const layer = (catalogId, extra = {}) => ({
    instanceId: `${catalogId}-1`,
    catalogId,
    category: 'title',
    position: 'top-right',
    scale: 1.4,
    visible: false,
    fields: {stale: 'value'},
    ...extra,
  });

  test('a retired layer is REPLACED, not dropped — the whole point', () => {
    const out = migrateOverlayStack([layer('subscribe')]);
    expect(out).toHaveLength(1);
    expect(out[0].catalogId).toBe('web-youtube-subscribe-1');
  });

  test('placement survives, because it is the user’s decision', () => {
    const [out] = migrateOverlayStack([layer('matchup-classic')]);
    expect(out.scale).toBe(1.4);
    expect(out.visible).toBe(false);
    expect(out.position).toBe('top-right');
  });

  test('fields are reset — the replacement has different field keys', () => {
    const [out] = migrateOverlayStack([layer('matchup-classic')]);
    expect(out.fields.stale).toBeUndefined();
  });

  test('category is corrected to the replacement’s own', () => {
    const [out] = migrateOverlayStack([layer('subscribe', {category: 'title'})]);
    expect(out.category).toBe(getCatalogItem('web-youtube-subscribe-1').category);
  });

  test('an active layer passes through by identity', () => {
    const keep = layer('counter-livein');
    expect(migrateOverlayStack([keep])[0]).toBe(keep);
  });

  test('an id that is neither active nor legacy is dropped, not left as a phantom', () => {
    expect(migrateOverlayStack([layer('deleted-long-ago')])).toEqual([]);
  });

  test('order is preserved — z-order is index-based', () => {
    const out = migrateOverlayStack([
      layer('ticker-teal'),
      layer('counter-livein'),
      layer('subscribe'),
    ]);
    expect(out.map(o => o.catalogId)).toEqual([
      'web-rolling-text-1',
      'counter-livein',
      'web-youtube-subscribe-1',
    ]);
  });

  test('junk input does not throw', () => {
    expect(migrateOverlayStack(null)).toEqual([]);
    expect(migrateOverlayStack([null, {}, layer('subscribe')])).toHaveLength(1);
  });
});
