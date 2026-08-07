import React, {useMemo} from 'react';
import {SvgXml} from 'react-native-svg';

/**
 * Renders an exported Figma SVG (raw XML from src/assets/overlays/*) and applies
 * a list of `transforms` (string -> string) so we keep Figma's exact art, fonts
 * and positioning while live values are swapped into its <text> nodes. Height is
 * derived from the viewBox.
 *
 * Build transforms with the helpers below:
 *   setText(marker, value)   replace the inner text of the <text> node whose
 *                            open tag contains `marker` (e.g. a font-size)
 *   setLiteral(find, value)  replace every occurrence of a literal placeholder
 *                            string (e.g. 'OBSCOREBOARD.COM')
 */
function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function setText(marker, value) {
  const v = escapeXml(value);
  const re = new RegExp(`(<text[^>]*${marker}[^>]*>)[\\s\\S]*?(</text>)`);
  return s => s.replace(re, (_m, open, close) => `${open}${v}${close}`);
}

// Replace the inner text of the single <tspan> whose open tag contains `marker`
// (e.g. a unique y="402"). Lets us address one line of a multi-line <text> node
// without disturbing the others — used by the full-screen scoreboard's two-line
// doubles names.
export function setTspan(marker, value) {
  const v = escapeXml(value);
  const re = new RegExp(`(<tspan[^>]*${marker}[^>]*>)[\\s\\S]*?(</tspan>)`);
  return s => s.replace(re, (_m, open, close) => `${open}${v}${close}`);
}

export function setLiteral(find, value) {
  const v = escapeXml(value);
  return s => s.split(find).join(v);
}

const SvgArt = React.memo(function SvgArt({xml, width, transforms, style}) {
  const out = useMemo(() => {
    let s = xml;
    for (const t of transforms || []) s = t(s);
    return s;
  }, [xml, transforms]);

  // A viewBox may start anywhere, and several of these arts deliberately use a
  // NEGATIVE origin to pad themselves (`viewBox="-142.5 -85 1425 850"`). Only
  // the width and height matter for the aspect, so the origin has to be parsed
  // and discarded rather than assumed to be "0 0" — assuming it silently sent
  // seven arts to the fallback ratio below, which rendered the fullscreen title
  // cards at half height (the art then shrank to fit and floated in dead space)
  // and two lower thirds at 3-5x too tall.
  const m = xml.match(/viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/);
  const ratio = m ? Number(m[2]) / Number(m[1]) : 0.3;
  const height = Math.round(width * ratio);

  return <SvgXml xml={out} width={width} height={height} style={style} />;
});

export default SvgArt;
