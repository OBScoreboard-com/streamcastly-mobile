import fs from 'fs';
import path from 'path';
import {
  parseWeight,
  resolveFontFamily,
  withOverlayFonts,
} from '../../src/components/overlays/overlayFonts';

const FONT_DIR = path.join(__dirname, '../../assets/fonts');
const ART_DIRS = ['web', 'common', 'matchup'].map(d =>
  path.join(__dirname, '../../src/assets/overlays', d),
);

const bundledFonts = () =>
  fs
    .readdirSync(FONT_DIR)
    .filter(f => /\.(ttf|otf)$/i.test(f))
    .map(f => f.replace(/\.(ttf|otf)$/i, ''));

/** Every (family, weight) pair any bundled art actually asks for. */
function usedFontPairs() {
  const pairs = new Map();
  for (const dir of ART_DIRS) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      const src = fs.readFileSync(path.join(dir, file), 'utf8');
      for (const tag of src.match(/<(?:text|tspan)\b[^>]*>/g) || []) {
        const fam = tag.match(/font-family="([^"]+)"/);
        if (!fam) continue;
        const w = tag.match(/font-weight="([^"]+)"/);
        const weight = w ? w[1] : '400';
        pairs.set(`${fam[1]}|${weight}`, {family: fam[1], weight, file});
      }
    }
  }
  return [...pairs.values()];
}

describe('parseWeight', () => {
  test('CSS keywords and numbers both land on a number', () => {
    expect(parseWeight('bold')).toBe(700);
    expect(parseWeight('normal')).toBe(400);
    expect(parseWeight('600')).toBe(600);
  });

  test('a missing or junk weight is treated as regular, per CSS', () => {
    expect(parseWeight(undefined)).toBe(400);
    expect(parseWeight('lighter-ish')).toBe(400);
  });
});

describe('resolveFontFamily', () => {
  test('family + weight collapse into one bundled PostScript name', () => {
    expect(resolveFontFamily('Sora', '600')).toBe('Sora-SemiBold');
    expect(resolveFontFamily('Unbounded', 'bold')).toBe('Unbounded-Bold');
  });

  test('CSS stacks resolve on their first family', () => {
    expect(resolveFontFamily("'Exo 2', sans-serif", '600')).toBe('Exo2-SemiBold');
    expect(resolveFontFamily('Exo 2, \'Exo 2\'', '400')).toBe('Exo2-Regular');
  });

  test('a per-weight family name carries its own weight', () => {
    // The tag says Roboto-Medium with no font-weight; it still means 500.
    expect(resolveFontFamily('Roboto-Medium', undefined)).toBe('Roboto-Medium');
    expect(resolveFontFamily("DINCondensed-Bold, 'DIN Condensed'", 'bold')).toBe(
      'DINCondensed-Bold',
    );
  });

  test('an unbundled weight snaps to the nearest bundled one', () => {
    // Urbanist ships Medium upward, so a 400 request must not fall back to the
    // system face — it takes the lightest bundled weight.
    expect(resolveFontFamily('Urbanist', '400')).toBe('Urbanist-Medium');
    expect(resolveFontFamily('Sora', '500')).toBe('Sora-SemiBold');
  });

  test('families we do not ship are left to the platform', () => {
    expect(resolveFontFamily('Arial, sans-serif', 'normal')).toBeNull();
    expect(resolveFontFamily('inherit', '400')).toBeNull();
    expect(resolveFontFamily('', '400')).toBeNull();
  });
});

describe('withOverlayFonts', () => {
  test('rewrites the family on a tag that declares one', () => {
    const out = withOverlayFonts('<text font-family="Sora" font-weight="600">x</text>');
    expect(out).toBe('<text font-family="Sora-SemiBold" font-weight="600">x</text>');
  });

  test('a tspan without a family is left to inherit its rewritten parent', () => {
    const src = '<text font-family="Sora" font-weight="400"><tspan x="0">x</tspan></text>';
    expect(withOverlayFonts(src)).toBe(
      '<text font-family="Sora-Regular" font-weight="400"><tspan x="0">x</tspan></text>',
    );
  });

  test('is idempotent — a second pass changes nothing', () => {
    const src =
      '<text font-family="Tomorrow" font-weight="600">a</text>' +
      '<text font-family="Sora" font-weight="700">b</text>';
    const once = withOverlayFonts(src);
    expect(withOverlayFonts(once)).toBe(once);
  });

  test('leaves non-text markup and unbundled families untouched', () => {
    const src = '<rect fill="#fff"/><text font-family="Arial, sans-serif">x</text>';
    expect(withOverlayFonts(src)).toBe(src);
  });

  test('null/empty art does not throw', () => {
    expect(withOverlayFonts('')).toBe('');
    expect(withOverlayFonts(null)).toBeNull();
  });
});

// These three arts are no longer rendered directly (the Pickleball boards are
// hand-drawn now), but any future component that swaps live text by matching
// exact `<text …>` literals would break silently if the font pass rewrote
// attributes inside those tags. Keeping the guard costs nothing and documents
// the hazard.
describe('literal-matched arts are not disturbed by the font pass', () => {
  const tierArts = ['snow-blue-tier', 'aqua-slate', 'red-classic'];

  test.each(tierArts)('%s art is byte-identical after resolving fonts', name => {
    const art = fs.readFileSync(
      path.join(__dirname, `../../src/assets/overlays/web/${name}.js`),
      'utf8',
    );
    const xml = art.slice(art.indexOf('`') + 1, art.lastIndexOf('`'));
    expect(withOverlayFonts(xml)).toBe(xml);
  });
});

// The point of the whole exercise: no overlay text may silently fall back to a
// system font. This reads the REAL arts and the REAL font directory, so it
// fails if someone adds an overlay using a face nobody bundled.
describe('every font the bundled arts ask for is actually shipped', () => {
  const pairs = usedFontPairs();

  test('the arts were found and scanned', () => {
    expect(pairs.length).toBeGreaterThan(10);
  });

  test.each(pairs.filter(p => !/^(Arial|inherit)/.test(p.family)))(
    'resolves %o to a bundled file',
    ({family, weight}) => {
      const resolved = resolveFontFamily(family, weight);
      expect(resolved).not.toBeNull();
      expect(bundledFonts()).toContain(resolved);
    },
  );
});
