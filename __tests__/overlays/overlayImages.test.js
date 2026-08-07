import fs from 'fs';
import path from 'path';
import {withOverlayImages} from '../../src/components/overlays/WebOverlay';
import {
  resolveOverlayImage,
  KNOWN_WEB_IMAGE_PATHS,
} from '../../src/assets/overlay-images';

/**
 * Some arts embed `<image href="/images/bg/…">` — a path served by the web app
 * and dead inside the app bundle. It renders as nothing without erroring, so
 * the graphic quietly loses a whole layer: the pink-grey title card was drawing
 * its text over an empty background instead of its gradient.
 *
 * NOTE: under Jest the React Native preset mocks asset resolution, so a bundled
 * URI is not observable. These assert the mapping and the substitution rule,
 * not the URI itself.
 */
const ART_DIRS = ['web', 'common', 'matchup'].map(d =>
  path.join(__dirname, '../../src/assets/overlays', d),
);

/** Every web-server path referenced by any bundled art. */
function referencedWebPaths() {
  const found = new Map();
  for (const dir of ART_DIRS) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.js')) continue;
      const src = fs.readFileSync(path.join(dir, file), 'utf8');
      for (const m of src.matchAll(/href="(\/[^"]+)"/g)) {
        if (m[1].startsWith('/placeholder-crests/')) continue; // filled per render
        if (!found.has(m[1])) found.set(m[1], []);
        found.get(m[1]).push(file.replace(/\.js$/, ''));
      }
    }
  }
  return found;
}

describe('resolveOverlayImage', () => {
  test('knows the pink-grey background the arts reference', () => {
    expect(KNOWN_WEB_IMAGE_PATHS).toContain('/images/bg/pink-gray-gradient-bg.webp');
  });

  test('an unknown path resolves to null rather than throwing', () => {
    expect(resolveOverlayImage('/images/bg/does-not-exist.png')).toBeNull();
  });
});

describe('withOverlayImages', () => {
  const resolves = resolveOverlayImage('/images/bg/pink-gray-gradient-bg.webp') != null;

  test('leaves an unmapped path alone, so nothing is lost that worked before', () => {
    const src = '<image href="/images/unknown.png" width="10"/>';
    expect(withOverlayImages(src)).toBe(src);
  });

  test('never touches the crest placeholders — those are filled per render', () => {
    const src = '<image href="/placeholder-crests/brazil.png" width="10"/>';
    expect(withOverlayImages(src)).toBe(src);
  });

  test('leaves absolute URLs and data URIs alone', () => {
    for (const href of ['https://x/a.png', 'data:image/png;base64,AAA']) {
      const src = `<image href="${href}"/>`;
      expect(withOverlayImages(src)).toBe(src);
    }
  });

  test('rewrites a mapped path when the asset resolves', () => {
    const src = '<image href="/images/bg/pink-gray-gradient-bg.webp" width="10"/>';
    const out = withOverlayImages(src);
    if (resolves) {
      expect(out).not.toContain('/images/bg/');
      expect(out).toContain('<image href=');
    } else {
      expect(out).toBe(src); // mocked away here; unchanged is the safe outcome
    }
  });

  test('null/empty art does not throw', () => {
    expect(withOverlayImages('')).toBe('');
    expect(withOverlayImages(null)).toBeNull();
  });
});

// The guard that matters: an art may not reference a web asset we do not ship,
// because the failure is invisible — the layer simply does not draw.
describe('every web asset the arts reference is bundled', () => {
  const refs = referencedWebPaths();

  test('the arts were scanned', () => {
    expect(refs.size).toBeGreaterThan(0);
  });

  test('no art references an unbundled web path', () => {
    const unbundled = [...refs.entries()]
      .filter(([p]) => !KNOWN_WEB_IMAGE_PATHS.includes(p))
      .map(([p, arts]) => `${p} (used by ${arts.join(', ')})`);
    expect(unbundled).toEqual([]);
  });

  test('the pink-grey background is referenced by the three arts that need it', () => {
    const arts = refs.get('/images/bg/pink-gray-gradient-bg.webp') || [];
    expect(arts.sort()).toEqual(
      ['header-footer-pink-gray', 'pink-gray', 'title-fullscreen-pink-gray'].sort(),
    );
  });
});
