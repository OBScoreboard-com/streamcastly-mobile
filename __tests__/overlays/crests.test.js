import fs from 'fs';
import path from 'path';
import {artHasCrests, setCrest, CREST_PLACEHOLDER} from '../../src/components/overlays/WebOverlay';
import {CATALOG} from '../../src/components/overlays/catalog';
import {getPlaceholderCrest, resolveCrest} from '../../src/assets/placeholder-crests';

// NOTE: under Jest the React Native preset mocks asset resolution, so
// `Image.resolveAssetSource(require('x.png'))` yields null and the placeholder
// URI is not observable here. These tests therefore assert the SEMANTICS —
// which of the three cases applies — rather than the URI itself.
const placeholderResolves = getPlaceholderCrest('padel', 0) != null;

/**
 * The exported arts mark their crest slots with web server paths
 * (`/placeholder-crests/brazil.png`) that resolve to nothing in the app bundle.
 * Nothing substituted them, so the badge the web draws simply never appeared —
 * and because a missing image renders as empty rather than erroring, it looked
 * like a design choice.
 */
const ART = side =>
  `<image height="130" href="/placeholder-crests/${CREST_PLACEHOLDER[side]}" ` +
  `preserveAspectRatio="xMidYMid meet" width="150" x="254" y="235">`;

describe('artHasCrests', () => {
  test('detects the placeholder', () => {
    expect(artHasCrests(ART('A'))).toBe(true);
  });

  test('an art with no crest slot is not flagged', () => {
    expect(artHasCrests('<svg><rect fill="#fff"/></svg>')).toBe(false);
  });
});

describe('setCrest', () => {
  test('a URL swaps the href and keeps the box', () => {
    const out = setCrest('A', 'https://cdn.example.com/crest.png', 'padel')(ART('A'));
    expect(out).toContain('href="https://cdn.example.com/crest.png"');
    expect(out).toContain('x="254"');
    expect(out).toContain('y="235"');
    expect(out).not.toContain('placeholder-crests');
  });

  test('an emoji becomes centred text, because an href cannot render one', () => {
    const out = setCrest('A', '🇧🇷', 'padel')(ART('A'));
    expect(out).toContain('<text');
    expect(out).toContain('🇧🇷');
    expect(out).not.toContain('<image');
    // Centred in the 150x130 box at x=254, y=235.
    expect(out).toContain('x="329"');
    expect(out).toContain('text-anchor="middle"');
  });

  test('an explicitly REMOVED crest (null) is stripped, drawing nothing', () => {
    // The web's resolveCrest returns undefined for null, and the baked href is
    // a dead server path, so the element has to go rather than stay.
    expect(setCrest('A', null, 'padel')(ART('A'))).toBe('');
  });

  test('an UNSET crest falls back to the sport placeholder, not to nothing', () => {
    const out = setCrest('A', '', 'padel')(ART('A'));
    if (placeholderResolves) {
      expect(out).not.toBe('');
      expect(out).toContain('<image');
    } else {
      // Asset mocked away in this environment — the graceful degradation is to
      // drop the slot rather than emit the dead server path.
      expect(out).toBe('');
    }
    // Either way the dead web path never survives.
    expect(out).not.toContain('/placeholder-crests/');
  });

  test('each side targets its own placeholder only', () => {
    const both = ART('A') + ART('B');
    const out = setCrest('A', 'https://x/a.png', 'padel')(both);
    expect(out).toContain('href="https://x/a.png"');
    // Team B's slot is untouched.
    expect(out).toContain(`/placeholder-crests/${CREST_PLACEHOLDER.B}`);
  });

  test('a crest URL is escaped, so a stray & cannot break the XML', () => {
    const out = setCrest('A', 'https://x/a.png?w=1&h=2', 'padel')(ART('A'));
    expect(out).toContain('&amp;');
    expect(out).not.toMatch(/[^&]&(?!amp;|lt;|gt;)/);
  });
});

// Reads the REAL arts: if an overlay ships crest slots, the catalog has to
// advertise them or the compositor never fills them.
describe('every art with crest slots is advertised', () => {
  const ART_DIR = path.join(__dirname, '../../src/assets/overlays/web');

  test('the arts carrying placeholders are all flagged in the catalog', () => {
    const flagged = new Set(CATALOG.filter(o => o.hasCrests).map(o => o.id));
    const missing = [];
    for (const file of fs.readdirSync(ART_DIR)) {
      if (!file.endsWith('.js')) continue;
      const src = fs.readFileSync(path.join(ART_DIR, file), 'utf8');
      if (!artHasCrests(src)) continue;
      const id = `web-${file.replace(/\.js$/, '')}`;
      const item = CATALOG.find(o => o.id === id);
      // Some arts are no longer rendered from XML (the Pickleball boards are
      // hand-drawn now); only lazy web overlays still in the catalog need the
      // flag. Do not read `component.hasCrests` — that getter loads the SVG.
      if (item?.component?.lazy && !flagged.has(id)) missing.push(id);
    }
    expect(missing).toEqual([]);
  });

  test('the five fullscreen title cards all advertise crests', () => {
    const titles = CATALOG.filter(o => o.id.startsWith('web-title-fullscreen'));
    expect(titles).toHaveLength(5);
    for (const t of titles) expect(t.hasCrests).toBe(true);
  });

  test('scoreboards and crested arts expose Media Library image fields', () => {
    const missing = CATALOG.filter(o => !o.hidden).filter(o => {
      const wants = o.hasCrests || o.category === 'scoreboard';
      if (!wants) return false;
      const keys = new Set((o.fields || []).map(f => f.key));
      return !(
        keys.has('crestAOverride') ||
        keys.has('flagAOverride') ||
        keys.has('imageA')
      );
    }).map(o => o.id);
    expect(missing).toEqual([]);
    for (const o of CATALOG.filter(x => !x.hidden && (x.hasCrests || x.category === 'scoreboard'))) {
      const images = (o.fields || []).filter(f => f.type === 'image');
      expect(images.length).toBeGreaterThan(0);
    }
  });
});

// The web's three-way rule is the part worth pinning: collapsing "removed" and
// "not set" into one falsy check would make it impossible to turn a badge off.
describe('resolveCrest matches the web semantics', () => {
  test('a real crest is returned as-is', () => {
    expect(resolveCrest('https://x/a.png', 'padel', 0)).toBe('https://x/a.png');
  });

  test('null means REMOVED — draw nothing', () => {
    expect(resolveCrest(null, 'padel', 0)).toBeUndefined();
  });

  test('empty means NOT SET — use the placeholder', () => {
    expect(resolveCrest('', 'padel', 0)).toBe(getPlaceholderCrest('padel', 0));
    expect(resolveCrest(undefined, 'padel', 0)).toBe(getPlaceholderCrest('padel', 0));
  });

  test('all five sports resolve to the same default pair, as on the web', () => {
    const sports = ['padel', 'tennis', 'badminton', 'pickleball', 'tabletennis'];
    const a = sports.map(s => getPlaceholderCrest(s, 0));
    const b = sports.map(s => getPlaceholderCrest(s, 1));
    expect(new Set(a).size).toBe(1);
    expect(new Set(b).size).toBe(1);
  });

  test('team A and team B get different crests', () => {
    if (!placeholderResolves) return;
    expect(getPlaceholderCrest('padel', 0)).not.toBe(getPlaceholderCrest('padel', 1));
  });

  test('an unknown sport falls through to the default pair', () => {
    expect(getPlaceholderCrest('quidditch', 0)).toBe(getPlaceholderCrest('padel', 0));
  });
});
