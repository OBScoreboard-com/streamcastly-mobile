import React from 'react';
import SvgArt from './SvgArt';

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
 * Factory for a web-exported overlay with editable text. `fields` is the list of
 * {key, default} the catalog exposes; live values arrive as props (spread from
 * the overlay instance's `fields`). Each provided value is rendered into its
 * matching <text> node, so the overlay is dynamic, not a static placeholder.
 */
export function makeWebOverlay(xml, fields = []) {
  // Available width for clamping = most of the art's width (leaves a small
  // margin so condensed text doesn't kiss the bar edges).
  const vb = xml.match(/viewBox="[\d.-]+\s+[\d.-]+\s+([\d.]+)/) || xml.match(/width="([\d.]+)"/);
  const maxWidth = vb ? parseFloat(vb[1]) * 0.9 : 0;
  return function WebOverlay({width, style, ...props}) {
    const transforms = [];
    for (const f of fields) {
      const val = props[f.key];
      if (val != null) transforms.push(setField(f.key, val, maxWidth));
    }
    return <SvgArt xml={xml} width={width} style={style} transforms={transforms} />;
  };
}
