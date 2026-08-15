import fs from 'fs';
import path from 'path';
import {getTemplate, templatesForSport, TEMPLATES} from '../../src/components/scoreboards';
import {getCatalogItem, catalogFor} from '../../src/components/overlays/catalog';

/**
 * Parity guard for the scoreboards ported from the web (lib/_svgs/*.tsx).
 *
 * Each row names the mobile board, its web source, and the geometry strings
 * that must be byte-identical in both files. If the web art is ever restyled,
 * these fail and point at the exact board that drifted — which matters because
 * nothing else here can tell you a board no longer looks like its original.
 *
 * The web repo is a sibling checkout; when it is absent the source-comparison
 * blocks skip and the mobile-only assertions still run.
 */
const WEB_SVGS = path.join(__dirname, '../../../OBScoreboard_Frontend/lib/_svgs');
const WEB_GAMES = path.join(__dirname, '../../../OBScoreboard_Frontend/lib/games.ts');
const MOBILE = path.join(__dirname, '../../src/components/scoreboards');
const FONT_DIR = path.join(__dirname, '../../assets/fonts');

// Faces the OS provides; everything else has to be in assets/fonts.
const SYSTEM_FONTS = new Set(['Arial', 'Helvetica', 'System']);

const BOARDS = [
  {
    id: 'tennis-blue',
    file: 'TennisBlueScoreboard.js',
    webFile: 'tennis-blue-scoreboard-svg.tsx',
    webKey: 'TennisBlueScoreboard',
    viewBox: '0 0 354 108',
    sports: ['tennis'],
    font: 'Roboto-Medium',
    // Column blocks, accent rail, row divider.
    paths: ['M237 27h39v81h-39z', 'M276 27h39v81h-39z', 'M315 27h39v81h-39z', 'M0 27h11v81H0z', 'M11 69h400'],
    baselines: ['57.882', '98.882'],
  },
  {
    id: 'tennis-purple',
    file: 'TennisPurple.js',
    webFile: 'tennis-purple-svg.tsx',
    webKey: 'TennisPurple',
    viewBox: '0 0 626 151',
    sports: ['tennis'],
    font: 'Arial',
    // Rows, games column, divider, both serve arrows.
    paths: [
      'M0 97h626v54H0z',
      'M0 41h626v54H0z',
      'M487 41h60v110h-60z',
      'M0 95h626v2H0z',
      'M10 68 0 58v20l10-10Z',
      'M10 124 0 114v20l10-10Z',
    ],
    baselines: ['78.26', '134.26'],
  },
  {
    id: 'tennis-radial-blue',
    file: 'TennisRadialBlue.js',
    webFile: 'tennis-radial-blue-svg.tsx',
    webKey: 'TennisRadialBlue',
    viewBox: '0 0 626 144.47',
    sports: ['tennis'],
    font: 'Inter_18pt-Regular',
    paths: [
      'M0 0h287.72v35.47H0z',
      'M0 89.47h626v1H0z',
      'M14 62.47l-9-9v18l9-9Z',
      'M14 117.47l-9-9v18l9-9Z',
    ],
    baselines: ['73.38', '128'],
  },
  {
    id: 'tennis-d-green',
    file: 'TennisDGreenScoreboard.js',
    webFile: 'tennis-d-green-scoreboard-svg.tsx',
    webKey: 'TennisDGreenScoreboard',
    viewBox: '0 0 1210.38 264.83',
    sports: ['tennis'],
    font: 'Roboto-Medium',
    paths: ['M0 0h368.62v52.77H0z', 'M937.94 52.77h111.92v212.06H937.94z', 'M1049.86 52.77h160.52v212.06h-160.52z'],
    baselines: ['139.24', '240.86', '138.35'],
  },
  {
    id: 'tennis-blue-white',
    file: 'TennisBlueWhiteScoreboard.js',
    webFile: 'tennis-blue-white-scoreboard-svg.tsx',
    webKey: 'TennisBlueWhiteScoreboard',
    viewBox: '0 0 1386.72 343.22',
    sports: ['tennis'],
    font: 'Roboto-Medium',
    // The rounded board plate.
    paths: ['M13.68 76.59h1359.36c7.55 0 13.68 6.13 13.68 13.68v245.92c0 3.88-3.15 7.03-7.03 7.03H13.68C6.13 343.22 0 337.09 0 329.54V90.28C0 82.73 6.13 76.6 13.68 76.6Z'],
    baselines: ['179.81', '181.61', '274.94'],
  },
  {
    id: 'badminton-1',
    file: 'BadmintonScoreboard1.js',
    webFile: 'badminton-scoreboard-1.tsx',
    webKey: 'BadmintonScoreboard1',
    // Width is derived from the match length, so only the height is fixed.
    viewBox: null,
    sports: ['badminton'],
    font: 'Sora-SemiBold',
    // Both panel plates and the two capsule halves, as template literals.
    paths: [
      'M9 34C9 20.193 20.193 9 34 9H${COL_X0}V75H9Z',
      'M9 75H${COL_X0}V141H34C20.193 141 9 129.807 9 116Z',
    ],
    baselines: ['50.5', '117.5', '53.2', '119.2'],
    viewBoxH: 150,
  },
  {
    id: 'badminton-2',
    file: 'BadmintonScoreboard2.js',
    webFile: 'badminton-scoreboard-2.tsx',
    webKey: 'BadmintonScoreboard2',
    viewBox: null,
    viewBoxH: 136,
    sports: ['badminton'],
    font: 'Sora-SemiBold',
    paths: ['m357 45-18-12.09L357 21z', 'm357 115-18-12.09L357 91z'],
    baselines: ['41.75', '43.2', '113.2'],
  },
  {
    id: 'badminton-3',
    file: 'BadmintonScoreboard3.js',
    webFile: 'badminton-scoreboard-3.tsx',
    webKey: 'BadmintonScoreboard3',
    viewBox: null,
    viewBoxH: 136,
    sports: ['badminton'],
    font: 'Urbanist-ExtraBold',
    paths: [],
    baselines: ['41.75', '110.75', '43.5', '112.5'],
  },
  {
    id: 'badminton-4',
    file: 'BadmintonScoreboard4.js',
    webFile: 'badminton-scoreboard-4.tsx',
    webKey: 'BadmintonScoreboard4',
    viewBox: null,
    viewBoxH: 134,
    sports: ['badminton'],
    font: 'Unbounded-SemiBold',
    paths: [],
    baselines: ['42.375', '110.375'],
  },
  {
    id: 'badminton-6',
    file: 'BadmintonScoreboard6.js',
    webFile: 'badminton-scoreboard-6.tsx',
    webKey: 'BadmintonScoreboard6',
    viewBox: null,
    viewBoxH: 139,
    sports: ['badminton'],
    font: 'Sora-Bold',
    paths: [],
    baselines: ['44', '112', '45.7', '113.7'],
  },
  {
    id: 'badminton-5',
    file: 'BadmintonScoreboard5.js',
    webFile: 'badminton-scoreboard-5.tsx',
    webKey: 'BadmintonScoreboard5',
    viewBox: null,
    viewBoxH: 139,
    sports: ['badminton'],
    font: 'SplineSans-SemiBold',
    // The hexagonal cell builders, copied verbatim.
    paths: ['M${x + 0.5} 9h58l6.5 7v39.5l-6.5 8.5h-58l-6.5-8.5V16z', 'M349 37.515 367 20v34z'],
    baselines: ['47.905', '113.905', '46.905', '112.905'],
  },
  {
    id: 'tennis-radial-colors-black',
    file: 'TennisRadialColorsBlack.js',
    webFile: 'tennis-radial-colors-black-svg.tsx',
    webKey: 'TennisRadialColorsBlack',
    viewBox: '0 0 625 146',
    sports: ['tennis'],
    font: 'FuturaPT-ExtraBold',
    paths: ['M0 37h625v109H0z', 'M0 0h279v37H0z', 'M26 91h576v1H26z', 'M15 64 5 54v20l10-10Z'],
    baselines: ['75.42', '130.42', '72.03', '127.03'],
  },
  {
    id: 'snow-blue-tier',
    file: 'PickleballBlue.js',
    webFile: 'pickleball-blue-svg.tsx',
    webKey: 'PickleballBlue',
    viewBox: '0 0 629.09 98.96',
    // Mobile sizes this one's canvas from the match, not from the art.
    widthFromMatch: true,
    sports: ['padel', 'pickleball', 'tabletennis'],
    font: 'Roboto-Black',
    paths: ['M2.27 22.08h326.05c1.26 0 2.27 1.77 2.27 3.94v70.92c0 1.12-.52 2.03-1.17 2.03H2.27C1.01 98.97 0 97.2 0 95.03v-69c0-2.18 1.02-3.94 2.27-3.94Z'],
    baselines: ['51.85', '89.36'],
  },
  {
    id: 'aqua-slate',
    file: 'PickleballGreen.js',
    webFile: 'pickleball-green-svg.tsx',
    webKey: 'PickleballGreen',
    viewBox: '0 0 458.99 92.48',
    // Mobile sizes this one's canvas from the match, not from the art.
    widthFromMatch: true,
    sports: ['padel', 'pickleball', 'tabletennis'],
    font: 'Roboto-Medium',
    paths: ['M0 0h122.89v18.91H0z', 'M0 18.91h275.37v73.57H0z'],
    baselines: ['48.91', '48.29', '82'],
  },
  {
    id: 'red-classic',
    file: 'PickleballRed.js',
    webFile: 'pickleball-red-svg.tsx',
    webKey: 'PickleballRed',
    viewBox: '0 0 501.85 91.44',
    // Mobile sizes this one's canvas from the match, not from the art.
    widthFromMatch: true,
    sports: ['padel', 'pickleball', 'tabletennis'],
    font: 'Roboto-Bold',
    paths: ['M0 1h189.08v22.78H0z', 'M0 22.63h346.35v68.8H0z', 'M346.35 22.63h41.1v68.8h-41.1z',
            'm332.62 47.31-7.4-7.4 7.4-7.41v14.81z'],
    baselines: ['46.41', '47.31', '81.76'],
  },
];

const webAvailable = fs.existsSync(WEB_SVGS);
const readWeb = b => fs.readFileSync(path.join(WEB_SVGS, b.webFile), 'utf8');
const readMobile = b => fs.readFileSync(path.join(MOBILE, b.file), 'utf8');

/**
 * The colour block for one overlay in the web registry.
 *
 * Scoped to the overlay's OWN entry: `defaultColor` sits above `scoreboardKey`
 * in each entry, so a character window around the key straddles the previous
 * entry and silently reads its palette instead. Splitting on the entry
 * delimiter is what keeps this honest.
 */
function webColorSlots(key) {
  const src = fs.readFileSync(WEB_GAMES, 'utf8');
  const array = src.slice(src.indexOf('export const overlays: OverlayConfig[] = ['));
  const entry = array.split('\n\t{\n').find(e => e.includes(`scoreboardKey: '${key}'`));
  if (!entry) throw new Error(`no web registry entry for ${key}`);
  const block = name => {
    const m = new RegExp(`${name}:\\s*\\{([\\s\\S]*?)\\n\\t\\t\\}`).exec(entry);
    return m ? Object.fromEntries([...m[1].matchAll(/(\w+):\s*'([^']+)'/g)].map(x => [x[1], x[2]])) : {};
  };
  return {defaultColor: block('defaultColor'), colorLabels: block('colorLabels')};
}

describe.each(BOARDS)('$id', board => {
  const item = () => getCatalogItem(board.id);

  test('is registered and reachable', () => {
    expect(getTemplate(board.id).id).toBe(board.id);
    expect(item()).toBeTruthy();
  });

  test('is offered for exactly the sports the web tags it with', () => {
    for (const sport of board.sports) {
      expect(templatesForSport(sport).map(t => t.id)).toContain(board.id);
      expect(catalogFor({sport, category: 'scoreboard'}).map(o => o.id)).toContain(board.id);
    }
    const others = ['padel', 'tennis', 'badminton', 'pickleball', 'tabletennis'].filter(
      s => !board.sports.includes(s),
    );
    for (const sport of others) {
      expect(templatesForSport(sport).map(t => t.id)).not.toContain(board.id);
    }
  });

  // The DISPLAY NAME is what an operator picks a board by, so it has to be the
  // web's. These are evocative rather than descriptive (Blue Whale, Carbon
  // Capsule, Laurel Medal), which is exactly why they drifted the first time —
  // a descriptive stand-in like "Tennis Blue" reads plausibly and hides the
  // mismatch. Note the web deliberately reuses a name across sports (both a
  // tennis and a pickleball board are "Snow Blue Tier"); that is safe because
  // they are never offered to the same sport.
  test('carries the web display name', () => {
    const src = fs.readFileSync(WEB_GAMES, 'utf8');
    const array = src.slice(src.indexOf('export const overlays: OverlayConfig[] = ['));
    const entry = array.split('\n\t{\n').find(e => e.includes(`scoreboardKey: '${board.webKey}'`));
    const name = /name:\s*'([^']+)'/.exec(entry);
    expect(name).toBeTruthy();
    expect(getTemplate(board.id).name).toBe(name[1]);
  });

  test('exposes editable colour slots to the inspector', () => {
    const it = item();
    expect(Object.keys(it.defaultColor || {}).length).toBeGreaterThan(0);
    // Every slot is grouped, and every grouped key exists.
    const grouped = Object.values(it.colorGroups || {}).flat().sort();
    expect(grouped).toEqual(Object.keys(it.defaultColor).sort());
    // Labels are the web's words, not generic placeholders.
    for (const label of Object.values(it.colorLabels || {})) {
      expect(label).not.toMatch(/^C\d+$/i);
    }
  });

  test('its font is either a system face or bundled', () => {
    if (SYSTEM_FONTS.has(board.font)) return;
    const fonts = fs.readdirSync(FONT_DIR).map(f => f.replace(/\.(ttf|otf)$/i, ''));
    expect(fonts).toContain(board.font);
  });

  (webAvailable ? describe : describe.skip)('matches the web source', () => {
    test('viewBox is identical', () => {
      if (!board.viewBox) {
        // Width is derived from the match length (see the board's own note);
        // only the fixed height can be compared.
        expect(readMobile(board)).toContain(`VIEWBOX_H = ${board.viewBoxH}`);
        expect(readWeb(board)).toContain(`\${vbWidthMax} ${board.viewBoxH}`);
        return;
      }
      expect(readWeb(board)).toContain(`viewBox="${board.viewBox}"`);
      const [, , w, h] = board.viewBox.split(' ');
      const mob = readMobile(board);
      // The Pickleball family DELIBERATELY departs from the web here. The web
      // draws a fixed canvas wide enough for about six score boxes and lets
      // anything beyond it overflow (`overflow: visible`); react-native-svg
      // clips instead, and a canvas a quarter wider than the art is a quarter
      // of dead space in everything that MEASURES the layer — the placement
      // editor's selection box, its drag bounds, its size ceiling. Mobile
      // reserves for the format instead (boardModel#reserveCells), which is
      // what the badminton boards already do. The height is still the web's.
      if (board.widthFromMatch) expect(mob).toContain('reserveCells(');
      else expect(mob).toContain(`VIEWBOX_W = ${w}`);
      expect(mob).toContain(`VIEWBOX_H = ${h}`);
    });

    // Boards whose art is entirely template-built (the badminton ones compute
    // every rect from their column constants) declare no literal paths.
    const paths = BOARDS.find(b => b.id === board.id).paths;
    (paths.length ? test.each(paths) : test.skip.each([['none']]))(
      'path %s is copied verbatim',
      d => {
        expect(readWeb(board)).toContain(d);
        expect(readMobile(board)).toContain(d);
      },
    );

    test('text baselines match', () => {
      for (const y of board.baselines) {
        expect(readWeb(board)).toContain(y);
        expect(readMobile(board)).toContain(y);
      }
    });

    test('colour defaults and labels are the web registry values', () => {
      const web = webColorSlots(board.webKey);
      const it = item();
      expect(Object.keys(web.defaultColor).length).toBeGreaterThan(0);
      expect(it.defaultColor).toEqual(web.defaultColor);
      expect(it.colorLabels).toEqual(web.colorLabels);
    });
  });
});

describe('the ported boards do not disturb the existing ones', () => {
  test('every registry entry still has a unique id', () => {
    const ids = TEMPLATES.map(t => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('padel keeps its own boards and gains no tennis-only ones', () => {
    const padel = templatesForSport('padel').map(t => t.id);
    // Padel takes the web's padel-family boards (the web tags these
    // 'padel, pickleball, pingpong') and none of the tennis-only ones.
    expect(padel).toContain('snow-blue-tier');
    expect(padel).not.toContain('tennis-blue');
    expect(padel).not.toContain('tennis-purple');
  });
});
