import fs from 'fs';
import path from 'path';
import art1 from '../../src/assets/overlays/web/rolling-text-1';
import art2 from '../../src/assets/overlays/web/rolling-text-2';
import {setMarqueeField, setField} from '../../src/components/overlays/WebOverlay';
import {
  getCatalogItem,
  catalogFor,
  migrateOverlayStack,
} from '../../src/components/overlays/catalog';

/**
 * The rolling-text arts are news crawls. They shipped as static text, so the
 * one thing a crawl must do — cope with any amount of text — was the one thing
 * they could not: setField condenses anything too wide via textLength +
 * lengthAdjust, squashing the arts' own 149-character default to ~59% width.
 */
const SLOT =
  '<text fill="#fff" font-family="Unbounded" font-size="35" data-f="f1">' +
  '<tspan x="354" y="69.125">original</tspan></text>';
const VIEW = 1920;
const run = (text, tick) =>
  setMarqueeField('f1', text, {tick, viewWidth: VIEW})(SLOT);
const xs = out => [...out.matchAll(/x="(-?[\d.]+)"/g)].map(m => parseFloat(m[1]));

describe('setMarqueeField never condenses', () => {
  test.each([10, 149, 400, 2000])('%i characters keep their natural width', n => {
    const out = run('a'.repeat(n), 0);
    expect(out).not.toContain('textLength');
    expect(out).not.toContain('lengthAdjust');
  });

  test('for contrast, the static path DOES condense the same text', () => {
    // Pins the actual defect: this is what the crawl used to render as.
    const out = setField('f1', 'a'.repeat(149), VIEW * 0.9)(SLOT);
    expect(out).toContain('lengthAdjust="spacingAndGlyphs"');
  });
});

describe('it actually scrolls', () => {
  test('the offset advances with tick', () => {
    const a = xs(run('a'.repeat(149), 0))[0];
    const b = xs(run('a'.repeat(149), 1))[0];
    const c = xs(run('a'.repeat(149), 2))[0];
    expect(b).toBeLessThan(a);
    expect(c).toBeLessThan(b);
  });

  test('two copies are emitted, one travel apart, so the loop is seamless', () => {
    const out = run('a'.repeat(149), 3);
    const [x1, x2] = xs(out);
    expect(out.match(/<text/g)).toHaveLength(2);
    expect(x2 - x1).toBeGreaterThan(VIEW); // gap never leaves the bar empty
  });

  test('it wraps rather than drifting away forever', () => {
    // The offset is modulo `travel`, so x stays in a fixed band no matter how
    // long the stream runs. (It does not return to the exact starting x —
    // `travel` is not a whole number of `speed` steps — so boundedness, not
    // periodicity, is the property that keeps the crawl on screen.)
    const text = 'a'.repeat(149);
    const start = xs(run(text, 0))[0];
    const all = Array.from({length: 5000}, (_, i) => xs(run(text, i))[0]);
    expect(Math.max(...all)).toBeLessThanOrEqual(start);
    // One full travel below the start is the furthest left it can ever go.
    const travel = xs(run(text, 0))[1] - start;
    expect(Math.min(...all)).toBeGreaterThan(start - travel);
  });

  test('a very long crawl is still bounded — hours in, it is still on screen', () => {
    const text = 'word '.repeat(2000);
    const start = xs(run(text, 0))[0];
    const travel = xs(run(text, 0))[1] - start;
    const late = xs(run(text, 60 * 60 * 6))[0]; // six hours of ticks
    expect(late).toBeLessThanOrEqual(start);
    expect(late).toBeGreaterThan(start - travel);
  });

  test('short text still fills the bar instead of repeating across it', () => {
    const [x1, x2] = xs(run('LIVE', 0));
    expect(x2 - x1).toBeGreaterThanOrEqual(VIEW);
  });

  test('longer text takes longer to loop — travel follows length', () => {
    const span = t => {
      const [a, b] = xs(run(t, 0));
      return b - a;
    };
    expect(span('a'.repeat(2000))).toBeGreaterThan(span('a'.repeat(149)));
  });
});

describe('it stays well-formed', () => {
  test('the baseline and styling of the slot are preserved', () => {
    const out = run('hello', 0);
    expect(out).toContain('y="69.125"');
    expect(out).toContain('font-family="Unbounded"');
    expect(out).toContain('font-size="35"');
  });

  test('the value is XML-escaped, so an & cannot break the document', () => {
    expect(run('Tom & Jerry <b>', 0)).not.toMatch(/[^&]&(?!amp;|lt;|gt;|#)/);
  });

  test('empty text emits an empty slot rather than looping whitespace', () => {
    expect(run('   ', 0)).toBe('<text fill="#fff" font-family="Unbounded" font-size="35" data-f="f1"></text>');
  });

  test('a slot that is not the target is untouched', () => {
    const other = '<text data-f="f2"><tspan x="10" y="10">LATEST</tspan></text>';
    expect(setMarqueeField('f1', 'x', {viewWidth: VIEW})(other)).toBe(other);
  });
});

// The wiring: without these the transform runs but nothing reaches the stream.
describe('the rolling-text overlays are wired as marquees', () => {
  test.each(['web-rolling-text-1', 'web-rolling-text-2'])('%s', id => {
    const item = getCatalogItem(id);
    expect(item.marquee).toBe(true); // -> canvas passes tick, stackHash re-captures
    expect(item.marqueeFields).toEqual(['f1']);
  });

  test('the crawl slot named here really exists in both arts', () => {
    for (const art of ['rolling-text-1', 'rolling-text-2']) {
      const src = fs.readFileSync(
        path.join(__dirname, `../../src/assets/overlays/web/${art}.js`),
        'utf8',
      );
      expect(src).toContain('data-f="f1"');
      // The art clips the scrolled copies for free — without a mask they would
      // be drawn across the whole frame instead of inside the bar.
      expect(src).toContain('mask="url(#crawl-feather-');
    }
  });
});

// Against the REAL arts. The synthetic slot above has one crawl slot; both
// shipped arts have THREE (the web pre-tiles the text and animates the group),
// and that difference is exactly what the first attempt at this got wrong —
// it treated each as its own marquee and emitted six copies at spacings baked
// for the export's string.
describe.each([
  ['rolling-text-1', art1],
  ['rolling-text-2', art2],
])('%s scrolls correctly', (name, art) => {
  const drawn = out =>
    [...out.matchAll(/data-f="f1"[^>]*><tspan x="(-?[\d.]+)"/g)].map(m => parseFloat(m[1]));
  const emptied = out => (out.match(/data-f="f1"[^>]*><\/text>/g) || []).length;
  const at = (text, tick) => setMarqueeField('f1', text, {tick, viewWidth: VIEW})(art);

  const SHORT = 'Match starts soon';
  const LONG = 'Breaking news item number seven. '.repeat(25);

  test('the art really does carry three pre-tiled crawl slots', () => {
    expect(art.match(/data-f="f1"/g)).toHaveLength(3);
  });

  test('one slot draws all copies; the redundant pre-tiled ones are emptied', () => {
    const out = at(LONG, 0);
    expect(drawn(out).length).toBeGreaterThanOrEqual(2);
    expect(emptied(out)).toBe(3 - 1);
  });

  test('spacing is recomputed from the text, not the export’s baked value', () => {
    const gapOf = t => {
      const x = drawn(at(t, 0));
      return x[1] - x[0];
    };
    expect(gapOf(LONG)).toBeGreaterThan(gapOf(SHORT));
    // The baked spacings (3360.7 / 3194.2) must not survive as the answer for
    // every string — that was the bug.
    expect(Math.abs(gapOf(SHORT) - 3360.7)).toBeGreaterThan(1);
    expect(Math.abs(gapOf(SHORT) - 3194.2)).toBeGreaterThan(1);
  });

  test.each([SHORT, LONG])('a copy covers the bar at every tick', text => {
    const span = (() => {
      const x = drawn(at(text, 0));
      return x[1] - x[0];
    })();
    for (let tick = 0; tick < 200; tick++) {
      const onScreen = drawn(at(text, tick)).some(x => x <= VIEW && x > -span);
      expect(onScreen).toBe(true);
    }
  });

  test('nothing is condensed, whatever the length', () => {
    expect(at(LONG, 5)).not.toContain('lengthAdjust');
  });

  test('the badge slot (f2) is left alone', () => {
    expect(at(LONG, 0)).toContain('data-f="f2"');
  });
});

// Removed from the library by request. Hidden, not excluded — they are the
// migration target for the retired mobile tickers, so deleting them from the
// catalog would silently drop that layer from every stream saved with one.
describe('the rolling-text overlays are out of the picker', () => {
  test.each(['web-rolling-text-1', 'web-rolling-text-2'])('%s is not offered', id => {
    expect(catalogFor({}).some(o => o.id === id)).toBe(false);
    expect(catalogFor({category: 'title'}).some(o => o.id === id)).toBe(false);
    for (const sport of ['padel', 'tennis', 'badminton', 'pickleball', 'tabletennis']) {
      expect(catalogFor({sport}).some(o => o.id === id)).toBe(false);
    }
  });

  test.each(['web-rolling-text-1', 'web-rolling-text-2'])('%s still resolves', id => {
    // A stream saved with it keeps rendering, and the ticker migration below
    // still has somewhere to land.
    expect(getCatalogItem(id)).toBeTruthy();
  });

  test('a stream saved with the old mobile tickers keeps its layer', () => {
    const out = migrateOverlayStack([
      {instanceId: 'a', catalogId: 'ticker-teal', category: 'ticker', fields: {}},
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].catalogId).toBe('web-rolling-text-1');
  });

  test('the standalone news crawl is gone, but the Watch-Along pair remain', () => {
    // Not "no marquee at all": the Watch-Along Tickers scroll too. They carry a
    // fixed layout and are designed to be used as a set, so they do not replace
    // a full-width crawl — but the library is not left without a scroller.
    const crawls = catalogFor({}).filter(o => o.marquee).map(o => o.id);
    expect(crawls).not.toContain('web-rolling-text-1');
    expect(crawls).not.toContain('web-rolling-text-2');
    expect(crawls.sort()).toEqual([
      'web-watch-along-ticker-blue',
      'web-watch-along-ticker-teal',
    ]);
  });
});
