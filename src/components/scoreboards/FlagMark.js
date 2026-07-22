import React from 'react';
import {Image as SvgImage, Text as SvgText} from 'react-native-svg';

// A team's `flag` value can be EITHER a user-provided flag image (a Media
// Library URL, category 'flag') or a legacy emoji string. FlagMark renders the
// right primitive inside an SVG scoreboard, as a drop-in for the boards' old
// `<SvgText x y fontSize>{flag}</SvgText>` node — same x/y (text baseline) and
// fontSize, so row geometry and the name offset stay unchanged.
//
// Image flags are drawn in a box of side ≈ fontSize (slightly wider, flags are
// landscape), top-anchored at the text baseline minus fontSize so they sit
// where the emoji glyph did. See memory: project-user-flags.
export function isImageFlag(flag) {
  return typeof flag === 'string' && /^https?:\/\//.test(flag);
}

// `square` draws the image in a 1:1 box — used when the mark is a team crest
// rather than a landscape flag.
export default function FlagMark({flag, x, y, fontSize = 34, square = false, ...textProps}) {
  if (!flag) return null;
  if (isImageFlag(flag)) {
    const size = Number(fontSize) || 34;
    const w = square ? size : Math.round(size * 1.34);
    return (
      <SvgImage
        href={{uri: flag}}
        x={x}
        y={y - size}
        width={w}
        height={size}
        preserveAspectRatio="xMidYMid meet"
      />
    );
  }
  return (
    <SvgText x={x} y={y} fontSize={fontSize} {...textProps}>
      {flag}
    </SvgText>
  );
}
