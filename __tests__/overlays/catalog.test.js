import fs from 'fs';
import path from 'path';
import {CATALOG, getCatalogItem, createOverlayInstance} from '../../src/components/overlays/catalog';
import {groupedColorSlots, resolveOverlayColors} from '../../src/components/overlays/overlayColors';
import {makeWebOverlay} from '../../src/components/overlays/WebOverlay';

describe('catalog colour wiring (smoke)', () => {
  test('visible web graphics have a catalog thumb so the grid never parses SVG', () => {
    const missing = CATALOG.filter(o => !o.hidden && o.kind === 'web' && !o.thumb).map(o => o.id);
    expect(missing).toEqual([]);
  });

  test('lazy web arts do not carry derived colours at catalog import', () => {
    const colourful = CATALOG.find(o => o.id === 'web-colourful');
    expect(colourful.component.lazy).toBe(true);
    expect(colourful.thumb).toBeTruthy();
    expect(colourful.defaultColor).toBeFalsy();
  });

  test('a thunk is not invoked until the overlay is actually used', () => {
    let called = 0;
    const Comp = makeWebOverlay(() => {
      called += 1;
      return '<svg viewBox="0 0 10 10"><rect fill="#111111"/></svg>';
    }, []);
    expect(Comp.lazy).toBe(true);
    expect(called).toBe(0);
    Comp.ensure();
    expect(called).toBe(1);
    expect(Comp.colorSlots.defaultColor.c1).toBe('#111111');
    Comp.ensure();
    expect(called).toBe(1);
  });

  test('every catalog item resolves without throwing', () => {
    for (const item of CATALOG) {
      expect(() => resolveOverlayColors(item, {customColors: {}})).not.toThrow();
    }
  });

  // Colour slots are read out of the exported SVG, so they exist for exactly
  // those web entries still rendered by makeWebOverlay. A handful are
  // deliberately swapped for live hand-written components (the tier boards
  // become Pickleball boards; the watch-along date/time/ticker become live
  // clocks) — those have no raw XML to read, and get slots only if hand-authored.
  test('every web art still rendered from exported XML derives colour slots', () => {
    const fromXml = CATALOG.filter(o => o.component?.lazy);
    expect(fromXml.length).toBeGreaterThan(20);
    for (const item of fromXml) {
      const slots = item.component.colorSlots;
      expect(Object.keys(slots.defaultColor).length).toBeGreaterThan(0);
      expect(slots.literals).toBeTruthy();
    }
  });

  // The three Pickleball aliases used to appear here: they rendered baked art
  // through WebTierBoard and could only expose the colours present in the SVG.
  // They are now hand-drawn boards carrying the web's twelve semantic slots, so
  // only the live-clock graphics remain without a palette.
  test('the components swapped for live ones are the only web entries without slots', () => {
    const without = CATALOG.filter(o => {
      if (!o.id.startsWith('web-')) return false;
      if (o.component?.lazy) {
        return !Object.keys(o.component.colorSlots?.defaultColor || {}).length;
      }
      return !Object.keys(o.defaultColor || {}).length;
    }).map(o => o.id);
    expect(without.sort()).toEqual(
      [
        'web-watch-along-date-blue',
        'web-watch-along-date-teal',
        'web-watch-along-ticker-blue',
        'web-watch-along-ticker-teal',
        'web-watch-along-time-blue',
        'web-watch-along-time-teal',
      ].sort(),
    );
  });

  test('a web art exposes grouped, editable slots', () => {
    const item = CATALOG.find(o => o.id === 'web-black-pill');
    const colors = resolveOverlayColors(item, {});
    const groups = groupedColorSlots(item, colors, 'padel');
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.flatMap(g => g.items).length).toBe(Object.keys(colors).length);
  });

  // The retired hand-written boards used role-named slots (bg, cellTop). Every
  // ACTIVE board is now a web port, so the slots are the web's own c1…cN keys
  // and the meaning lives in colorLabels — that pairing is the thing to guard,
  // since a cN key with no label is an unlabelled swatch in the editor.
  test('the default board declares web-style cN slots, each with a label', () => {
    const item = getCatalogItem('snow-blue-tier');
    const keys = Object.keys(item.defaultColor);
    expect(keys).toContain('c1');
    expect(item.colorLabels.c1).toBe('Notice Background');
    for (const k of keys) expect(typeof item.colorLabels[k]).toBe('string');
  });

  test('a fresh instance starts with no colour overrides and full scale', () => {
    const inst = createOverlayInstance('snow-blue-tier');
    expect(inst.customColors).toEqual({});
    expect(inst.scale).toBe(1);
    // …and therefore renders the board's own palette.
    expect(resolveOverlayColors(getCatalogItem('snow-blue-tier'), inst).c1).toBe('#e6e7e7');
  });

  test('scoreboards advertise the name capabilities', () => {
    const item = getCatalogItem('tennis-d-green');
    expect(item.configs.hasCustomTeamNames).toBe(true);
    expect(item.configs.hasAbbreviateTeamNames).toBe(true);
  });
});

// Display names are what an operator picks by, so every overlay that HAS a web
// counterpart must carry the web's name for it. This is a whole-catalog sweep
// rather than a per-board list, so a newly added overlay is covered the moment
// it lands. Boards are mapped explicitly because their mobile ids do not
// resemble the web keys; everything else matches on the name itself, which is
// how the extraction produced them.
describe('overlay names match the web', () => {
  const WEB_GAMES = path.join(__dirname, '../../../OBScoreboard_Frontend/lib/games.ts');
  const PORTED_BOARDS = {
    'tennis-blue': 'TennisBlueScoreboard', 'tennis-purple': 'TennisPurple',
    'tennis-radial-blue': 'TennisRadialBlue', 'tennis-d-green': 'TennisDGreenScoreboard',
    'tennis-blue-white': 'TennisBlueWhiteScoreboard',
    'tennis-radial-colors-black': 'TennisRadialColorsBlack',
    'badminton-1': 'BadmintonScoreboard1', 'badminton-2': 'BadmintonScoreboard2',
    'badminton-3': 'BadmintonScoreboard3', 'badminton-4': 'BadmintonScoreboard4',
    'badminton-5': 'BadmintonScoreboard5', 'badminton-6': 'BadmintonScoreboard6',
    'snow-blue-tier': 'PickleballBlue', 'aqua-slate': 'PickleballGreen',
    'red-classic': 'PickleballRed', 'padel-fullscreen': 'PadelFullscreenScoreboard',
  };

  const available = fs.existsSync(WEB_GAMES);
  const webNames = () => {
    const src = fs.readFileSync(WEB_GAMES, 'utf8');
    const array = src.slice(src.indexOf('export const overlays: OverlayConfig[] = ['));
    const byKey = new Map();
    for (const chunk of array.split('\n\t{\n')) {
      const k = /scoreboardKey:\s*'([^']+)'/.exec(chunk);
      const n = /name:\s*'([^']+)'/.exec(chunk);
      if (k && n) byKey.set(k[1], n[1]);
    }
    return byKey;
  };

  (available ? test : test.skip)('every ported board uses the web name', () => {
    const names = webNames();
    const wrong = [];
    for (const [id, key] of Object.entries(PORTED_BOARDS)) {
      const item = getCatalogItem(id);
      if (!item) continue;
      const want = names.get(key);
      if (want && item.name !== want) wrong.push(`${id}: "${item.name}" should be "${want}"`);
    }
    expect(wrong).toEqual([]);
  });

  (available ? test : test.skip)('no other overlay drifted from its web name', () => {
    const names = new Set(webNames().values());
    // Anything carrying a `web-` id came from the extraction and should still
    // spell its name the way the web does.
    const wrong = CATALOG.filter(o => o.id.startsWith('web-') && !names.has(o.name)).map(
      o => `${o.id}: "${o.name}"`,
    );
    expect(wrong).toEqual([]);
  });
});
