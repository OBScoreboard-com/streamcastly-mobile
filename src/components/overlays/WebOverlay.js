import React, {useMemo} from 'react';
import SvgArt from './SvgArt';
import {deriveColorSlots, recolorTransform} from './overlayColors';
import {withOverlayFonts} from './overlayFonts';
import {getPlaceholderCrest} from '../../assets/placeholder-crests';
import {resolveOverlayImage} from '../../assets/overlay-images';

// Escape user text for safe injection into SVG XML.
function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Rough advance width of a string at a given font size (avg glyph ≈ 0.56em).
// Only used to decide whether text would overflow its bar — not for layout.
function estWidth(text, fontSize) {
  return String(text).length * fontSize * 0.56;
}

/**
 * Replace a text slot with a SCROLLING copy of the value — a news crawl.
 *
 * Two things made the rolling-text arts wrong, and both are about TEXT LENGTH,
 * which is the one thing a crawl exists to cope with:
 *
 *  1. `setField` condenses anything too wide via textLength +
 *     lengthAdjust="spacingAndGlyphs". The arts' own 149-character default was
 *     squeezed to 59% of its natural width, and worse the more you typed.
 *  2. The arts PRE-TILE the crawl: each carries three copies of the same
 *     `data-f` slot, spaced by the width of whatever string the export happened
 *     to contain (3360.7px in rolling-text-1, 3194.2px in rolling-text-2). In
 *     the browser a CSS animation slides that group. Those spacings are frozen
 *     at export, so any other text tiles wrong — visible gaps if it is shorter,
 *     overlapping copies if it is longer.
 *
 * So this ignores the baked spacing and re-lays the tiling out from the actual
 * text: copy i sits at `baseX + i*travel`, all shifted left by an offset derived
 * from `tick`. The first slot in the art emits every copy; the art's remaining
 * pre-tiled slots are emptied, since they are now redundant.
 *
 * Two copies are enough to cover the frame (`travel >= viewWidth`, so as one
 * copy leaves on the left the next is already entering on the right), but an
 * art carrying more slots keeps that many, which costs nothing and leaves
 * margin.
 *
 * How it scrolls without an animation: the offset is derived from `tick`, the
 * same trick anim.js's <Marquee> uses for its capture copy. That is what makes
 * it work ON AIR — the burned frame is a still, so a real animation would never
 * reach the stream, whereas a tick-derived offset advances every time the stack
 * re-captures (stackHash folds in `marquee`, so it does).
 *
 * The art clips the result for free: these slots sit inside a
 * `<g mask="url(#crawl-feather-…)">` whose mask rect is the full frame, so a
 * copy scrolled past either edge is masked out rather than drawn over the bar.
 *
 * `travel` is never allowed below `viewWidth`, or a line shorter than the bar
 * would repeat several times across the frame instead of reading as one crawl.
 */
export function setMarqueeField(key, value, opts = {}) {
  const {tick = 0, speed = 90, gap = 140, viewWidth = 0} = opts;
  const text = String(value ?? '');
  const v = escapeXml(text);
  const re = new RegExp(`<text([^>]*\\bdata-f="${key}"[^>]*)>([\\s\\S]*?)</text>`, 'g');

  return s => {
    const slots = s.match(re);
    if (!slots) return s;
    // At least two copies, so one is always entering as another leaves.
    const copies = Math.max(2, slots.length);
    let first = true;

    return s.replace(re, (m, attrs, inner) => {
      // Nothing to scroll — emit the slot empty rather than looping whitespace.
      if (!text.trim()) return `<text${attrs}></text>`;
      // Only the first slot draws; the art's other pre-tiled copies are
      // replaced by this one's, laid out for the text actually being shown.
      if (!first) return `<text${attrs}></text>`;
      first = false;

      const fsMatch = attrs.match(/font-size="([\d.]+)/) || inner.match(/font-size="([\d.]+)/);
      const fs = fsMatch ? parseFloat(fsMatch[1]) : 48;
      // Keep the slot's own baseline: only x moves.
      const tspan = inner.match(/<tspan([^>]*)>/);
      const tattrs = tspan ? tspan[1] : '';
      const xm = tattrs.match(/\bx="(-?[\d.]+)"/);
      const ym = tattrs.match(/\by="(-?[\d.]+)"/);
      const x = xm ? parseFloat(xm[1]) : 0;
      const y = ym ? ym[1] : '0';

      const content = Math.max(estWidth(text, fs), viewWidth);
      const travel = content + gap;
      const offset = travel > 0 ? (tick * speed) % travel : 0;

      let out = '';
      for (let i = 0; i < copies; i++) {
        out += `<text${attrs}><tspan x="${(x - offset + i * travel).toFixed(1)}" y="${y}">${v}</tspan></text>`;
      }
      return out;
    });
  };
}

/**
 * Build a transform that replaces the text of every `<text data-f="KEY">` node
 * (markers injected at extraction time). It swaps only the first <tspan>'s text
 * — preserving the tspan's x/y positioning — or the raw text content when there
 * is no tspan. Targeted by marker, so numeric placeholders like "0" are safe.
 *
 * `maxWidth` (art units) clamps overflow: these lower-thirds bake a fixed
 * font-size with no wrapping, so a long value would spill past the bar. When the
 * value is estimated to exceed `maxWidth` we add textLength + lengthAdjust so it
 * condenses to fit; short values are left untouched (textLength would otherwise
 * stretch them edge-to-edge).
 */
export function setField(key, value, maxWidth = 0) {
  const v = escapeXml(value);
  const re = new RegExp(`<text([^>]*\\bdata-f="${key}"[^>]*)>([\\s\\S]*?)</text>`, 'g');
  return s =>
    s.replace(re, (m, attrs, inner) => {
      const fsMatch = attrs.match(/font-size="([\d.]+)/) || inner.match(/font-size="([\d.]+)/);
      const fs = fsMatch ? parseFloat(fsMatch[1]) : 48;
      const clamp = maxWidth > 0 && String(value).trim() !== '' && estWidth(value, fs) > maxWidth;
      const lenAttr = clamp ? ` textLength="${Math.round(maxWidth)}" lengthAdjust="spacingAndGlyphs"` : '';

      if (/<tspan/.test(inner)) {
        let done = false;
        const next = inner.replace(/<tspan([^>]*)>[\s\S]*?<\/tspan>/, (mm, tattrs) => {
          done = true;
          return `<tspan${tattrs}${lenAttr}>${v}</tspan>`;
        });
        return `<text${attrs}>${done ? next : `<tspan${lenAttr}>${v}</tspan>`}</text>`;
      }
      return `<text${attrs}${lenAttr}>${v}</text>`;
    });
}

/**
 * The exported arts mark their two crest slots with placeholder images —
 * `href="/placeholder-crests/brazil.png"` for team A, `spain.png` for team B.
 * Those are WEB SERVER paths: they resolve to nothing in the app bundle, so the
 * slot rendered empty. The web fills them from the match
 * (`teamACrest`/`teamBCrest` in hooks/use-title-overlay.ts); this is the
 * equivalent.
 */
export const CREST_PLACEHOLDER = {A: 'brazil.png', B: 'spain.png'};

/** True when an art has crest slots at all, so the catalog can advertise it. */
export function artHasCrests(xml) {
  return xml.includes('/placeholder-crests/');
}

const isUrl = v => typeof v === 'string' && /^(https?:|file:|data:)/.test(v);

/**
 * Fill one crest slot. A URL swaps the `href`; an emoji flag replaces the whole
 * `<image>` with centred `<text>`, because react-native-svg cannot render an
 * emoji through an image href. The art's own box is reused either way, so the
 * crest lands exactly where the web puts it.
 *
 * An empty mark leaves the placeholder in place, which renders as nothing —
 * matching the web, where the crest is only drawn when the team has one.
 */
export function setCrest(side, mark, gameType) {
  const file = CREST_PLACEHOLDER[side];
  const re = new RegExp(`<image([^>]*?)href="/placeholder-crests/${file}"([^>]*?)>`, 'g');
  // `mark === null` means the operator REMOVED the crest — draw nothing, as the
  // web does. Anything else falsy means "not set", which shows the placeholder.
  const resolved =
    mark === null
      ? null
      : mark || getPlaceholderCrest(gameType, side === 'B' ? 1 : 0);
  return s =>
    s.replace(re, (tag, before, after) => {
      // The baked href is a WEB SERVER path that resolves to nothing here, so
      // an unfilled slot has to be stripped rather than left in place.
      if (!resolved) return '';
      if (isUrl(resolved)) return `<image${before}href="${escapeXml(resolved)}"${after}>`;
      const mark2 = resolved;
      const attrs = before + after;
      const num = name => {
        const m = attrs.match(new RegExp(`\\b${name}="([\\d.-]+)"`));
        return m ? parseFloat(m[1]) : 0;
      };
      const x = num('x');
      const y = num('y');
      const w = num('width');
      const h = num('height');
      // Centre the glyph in the slot; 0.8 of the box reads like the artwork.
      const size = Math.min(w, h) * 0.8;
      return (
        `<text x="${x + w / 2}" y="${y + h / 2 + size * 0.35}" font-size="${size}" ` +
        `text-anchor="middle">${escapeXml(mark2)}</text>`
      );
    });
}

/**
 * Point any `<image>` that references a web server path at its bundled asset.
 *
 * Done once per art rather than per render: these paths are baked into the
 * export and never change with match state. An unmapped path is left alone, so
 * an art referencing something we do not ship degrades to today's behaviour
 * instead of losing the element entirely.
 */
export function withOverlayImages(xml) {
  if (!xml) return xml;
  return xml.replace(/href="(\/[^"]+)"/g, (whole, webPath) => {
    if (webPath.startsWith('/placeholder-crests/')) return whole; // handled per-render
    const bundled = resolveOverlayImage(webPath);
    return bundled ? `href="${bundled}"` : whole;
  });
}

/**
 * Factory for a web-exported overlay with editable text. `fields` is the list of
 * {key, default} the catalog exposes; live values arrive as props (spread from
 * the overlay instance's `fields`). Each provided value is rendered into its
 * matching <text> node, so the overlay is dynamic, not a static placeholder.
 *
 * `rawXmlOrLoad` is either the SVG string or a thunk that returns it
 * (`() => require('…/web/colourful').default`). The thunk is what keeps the
 * catalog from evaluating ~1.8MB of XML at import — Metro still bundles the
 * module, but the string is not created until the overlay is actually placed
 * on a stack. Colour slots are derived on that first load and cached.
 *
 * Recolouring arrives as a `colors` prop.
 */
export function makeWebOverlay(rawXmlOrLoad, fields = []) {
  const load = typeof rawXmlOrLoad === 'function' ? rawXmlOrLoad : () => rawXmlOrLoad;
  const lazy = typeof rawXmlOrLoad === 'function';

  let loaded = false;
  let xmlCache = null;
  let slots = {defaultColor: {}, colorLabels: {}, colorGroups: {}, literals: {}};
  let hasCrests = false;
  let maxWidth = 0;
  let viewWidth = 0;
  let colorItem = {defaultColor: {}, colorLiterals: {}};

  function ensure() {
    if (loaded) return xmlCache;
    const raw = load();
    const rawXml = typeof raw === 'string' ? raw : raw?.default ?? String(raw ?? '');
    xmlCache = withOverlayImages(withOverlayFonts(rawXml));
    const vb =
      rawXml.match(/viewBox="[\d.-]+\s+[\d.-]+\s+([\d.]+)/) || rawXml.match(/width="([\d.]+)"/);
    maxWidth = vb ? parseFloat(vb[1]) * 0.9 : 0;
    viewWidth = vb ? parseFloat(vb[1]) : 0;
    slots = deriveColorSlots(rawXml);
    hasCrests = artHasCrests(rawXml);
    colorItem = {defaultColor: slots.defaultColor, colorLiterals: slots.literals};
    loaded = true;
    return xmlCache;
  }

  const art = () => ensure();

  const WebOverlay = function WebOverlay({
    width,
    style,
    colors,
    crestA,
    crestB,
    gameType,
    // Set by the compositor for overlays the catalog marks `marquee`. `tick`
    // advances once a second; `marqueeFields` names the slots that scroll.
    tick = 0,
    marqueeFields = null,
    ...props
  }) {
    ensure();
    const scrollSet = useMemo(
      () => new Set(Array.isArray(marqueeFields) ? marqueeFields : []),
      // Compared by content: the compositor hands back a fresh array each render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [Array.isArray(marqueeFields) ? marqueeFields.join(',') : ''],
    );
    const scrolls = scrollSet.size > 0;

    // Memoise on the VALUES, not on transform-function identity. Building the
    // transforms inline made a fresh array every render, so the memo could
    // never hit: every render re-ran each replace over the whole art and handed
    // SvgXml a new string, forcing a full XML re-parse. The largest art here is
    // 1.3MB (it carries eight embedded PNGs), and this runs while streaming.
    const key = useMemo(
      () =>
        JSON.stringify([
          fields.map(f => props[f.key] ?? null),
          colors ?? null,
          crestA === null ? 'none' : crestA ?? '',
          crestB === null ? 'none' : crestB ?? '',
          gameType ?? '',
          // Only a scrolling art re-renders per tick; folding tick in
          // unconditionally would re-parse every static art once a second.
          scrolls ? tick : 0,
        ]),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [...fields.map(f => props[f.key]), colors, crestA, crestB, gameType, scrolls, tick],
    );

    const out = useMemo(() => {
      let s = art();
      for (const f of fields) {
        const val = props[f.key];
        if (val == null) continue;
        // A crawl slot scrolls; every other slot keeps the clamp-to-fit rule.
        s = scrollSet.has(f.key)
          ? setMarqueeField(f.key, val, {tick, viewWidth})(s)
          : setField(f.key, val, maxWidth)(s);
      }
      if (hasCrests) {
        s = setCrest('A', crestA, gameType)(s);
        s = setCrest('B', crestB, gameType)(s);
      }
      const recolor = recolorTransform(colorItem, colors);
      if (recolor) s = recolor(s);
      return s;
      // `key` folds in every field value and the colour map, so this recomputes
      // exactly when the rendered art would actually differ.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    return <SvgArt xml={out} width={width} style={style} />;
  };
  WebOverlay.lazy = lazy;
  WebOverlay.ensure = ensure;
  Object.defineProperty(WebOverlay, 'colorSlots', {
    configurable: true,
    enumerable: true,
    get() {
      ensure();
      return slots;
    },
  });
  Object.defineProperty(WebOverlay, 'hasCrests', {
    configurable: true,
    enumerable: true,
    get() {
      ensure();
      return hasCrests;
    },
  });
  return WebOverlay;
}
