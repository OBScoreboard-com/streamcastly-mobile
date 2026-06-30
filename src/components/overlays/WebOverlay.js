import React from 'react';
import SvgArt from './SvgArt';

// Escape user text for safe injection into SVG XML.
function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Build a transform that replaces the text of every `<text data-f="KEY">` node
 * (markers injected at extraction time). It swaps only the first <tspan>'s text
 * — preserving the tspan's x/y positioning — or the raw text content when there
 * is no tspan. Targeted by marker, so numeric placeholders like "0" are safe
 * (unlike a blind literal replace).
 */
export function setField(key, value) {
  const v = escapeXml(value);
  const re = new RegExp(`<text([^>]*\\bdata-f="${key}"[^>]*)>([\\s\\S]*?)</text>`, 'g');
  return s =>
    s.replace(re, (m, attrs, inner) => {
      let next;
      if (/<tspan/.test(inner)) {
        let done = false;
        next = inner.replace(/(<tspan[^>]*>)[\s\S]*?(<\/tspan>)/, (mm, o, c) => {
          done = true;
          return o + v + c;
        });
        if (!done) next = `<tspan>${v}</tspan>`;
      } else {
        next = v;
      }
      return `<text${attrs}>${next}</text>`;
    });
}

/**
 * Factory for a web-exported overlay with editable text. `fields` is the list of
 * {key, default} the catalog exposes; live values arrive as props (spread from
 * the overlay instance's `fields`). Each provided value is rendered into its
 * matching <text> node, so the overlay is dynamic, not a static placeholder.
 */
export function makeWebOverlay(xml, fields = []) {
  return function WebOverlay({width, style, ...props}) {
    const transforms = [];
    for (const f of fields) {
      const val = props[f.key];
      if (val != null) transforms.push(setField(f.key, val));
    }
    return <SvgArt xml={xml} width={width} style={style} transforms={transforms} />;
  };
}
