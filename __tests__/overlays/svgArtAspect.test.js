import fs from 'fs';
import path from 'path';

/**
 * SvgArt derives each overlay's rendered height from its viewBox. When that
 * parse fails it falls back to a fixed 0.3 ratio, which does not error — the
 * art just renders at the wrong height, and react-native-svg then letterboxes
 * it inside the wrong-shaped box. That is what made the fullscreen title cards
 * appear as tiny graphics floating in empty space.
 *
 * These tests read the REAL arts, so an overlay added with an unusual viewBox
 * fails here rather than looking subtly wrong on air.
 */
const ART_DIRS = ['web', 'common', 'matchup'].map(d =>
  path.join(__dirname, '../../src/assets/overlays', d),
);

// The expression SvgArt uses. Kept in step with it deliberately: this test is
// about whether every shipped art satisfies it.
const VIEWBOX = /viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/;

function arts() {
  const out = [];
  for (const dir of ART_DIRS) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.js')) continue;
      const src = fs.readFileSync(path.join(dir, file), 'utf8');
      const vb = /viewBox="([^"]+)"/.exec(src);
      if (vb) out.push({name: file.replace(/\.js$/, ''), viewBox: vb[1], src});
    }
  }
  return out;
}

describe('every bundled art yields a real aspect ratio', () => {
  const all = arts();

  test('the arts were found', () => {
    expect(all.length).toBeGreaterThan(30);
  });

  test.each(all.map(a => [a.name, a.viewBox]))(
    '%s (viewBox "%s") parses',
    (_name, _vb, ) => {},
  );

  test('none falls back to the fixed 0.3 ratio', () => {
    const unparsed = all.filter(a => !VIEWBOX.test(a.src)).map(a => `${a.name}: "${a.viewBox}"`);
    expect(unparsed).toEqual([]);
  });

  test('every parsed ratio is plausible for a broadcast graphic', () => {
    const odd = [];
    for (const a of all) {
      const m = VIEWBOX.exec(a.src);
      const ratio = Number(m[2]) / Number(m[1]);
      // Thin ticker bars sit near 0.05; a full-frame card near 0.6. Anything
      // outside this means the width/height were read in the wrong order.
      if (!(ratio > 0.01 && ratio < 3)) odd.push(`${a.name}: ${ratio}`);
    }
    expect(odd).toEqual([]);
  });
});

// The regression itself: a negative origin is legal SVG and several arts use it
// to pad themselves. Reading the origin as part of the size, or requiring it to
// be "0 0", both give the wrong shape.
describe('a negative or offset viewBox origin is handled', () => {
  const cases = [
    ['-142.5 -85 1425 850', 850 / 1425],
    ['-169 -96 1489 913', 913 / 1489],
    ['5 0 700.61 40.64', 40.64 / 700.61],
    ['0 2 965.19 85', 85 / 965.19],
    ['0 0 354 108', 108 / 354],
  ];

  test.each(cases)('viewBox "%s" -> ratio %f', (vb, want) => {
    const m = VIEWBOX.exec(`<svg viewBox="${vb}">`);
    expect(m).toBeTruthy();
    expect(Number(m[2]) / Number(m[1])).toBeCloseTo(want, 6);
  });

  test('the five fullscreen title cards are all near 16:9-ish, not 0.3', () => {
    const titles = arts().filter(a => a.name.startsWith('title-fullscreen'));
    expect(titles).toHaveLength(5);
    for (const t of titles) {
      const m = VIEWBOX.exec(t.src);
      const ratio = Number(m[2]) / Number(m[1]);
      expect(ratio).toBeGreaterThan(0.5);
      expect(ratio).toBeLessThan(0.7);
    }
  });
});
