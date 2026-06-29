import React from 'react';
import SvgArt from './SvgArt';

/**
 * Factory that wraps a raw Figma-exported SVG string as a width-driven overlay
 * component. These exports are STATIC art (flattened paths + embedded images, no
 * <text> nodes), so there are no live value transforms — the graphic just scales
 * to `width` (height derived from the viewBox by SvgArt).
 *
 *   component: makeSvgOverlay(myXml)
 */
export default function makeSvgOverlay(xml) {
  return function SvgGraphic({width, style}) {
    return <SvgArt xml={xml} width={width} style={style} />;
  };
}
