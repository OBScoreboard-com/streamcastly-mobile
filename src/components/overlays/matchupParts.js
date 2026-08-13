import React from 'react';
import {Rect, Image as SvgImage, Text as SvgText} from 'react-native-svg';
import {BROADCAST_BODY} from './overlayFonts';

/**
 * Shared building blocks for the editable Matchup cards (Bold / Classic / Pro).
 * Each card supplies its own chrome (gradients, bars, panels) but reuses these
 * for the two media-bound picture slots and the centred, auto-shrinking labels,
 * so the three skins stay consistent and the logic lives in one place.
 */
export function initial(s) {
  const t = String(s || '').trim();
  return t ? t[0].toUpperCase() : '?';
}

// One picture slot: the user's media (cover-cropped) or a lettered placeholder
// tinted to the card's theme (`ph` = {bg, stroke, text}).
export function MatchupImageSlot({uri, x, y, w, h, rx = 8, seed, ph}) {
  if (uri) {
    return (
      <SvgImage x={x} y={y} width={w} height={h} href={{uri}} preserveAspectRatio="xMidYMid slice" />
    );
  }
  return (
    <>
      <Rect x={x} y={y} width={w} height={h} rx={rx} fill={ph.bg} stroke={ph.stroke} strokeWidth={2} />
      <SvgText
        x={x + w / 2}
        y={y + h / 2 + h * 0.16}
        fill={ph.text}
        fontFamily={BROADCAST_BODY}
        fontWeight="900"
        fontSize={Math.round(h * 0.42)}
        textAnchor="middle">
        {initial(seed)}
      </SvgText>
    </>
  );
}

// Centred, single-line label. `max` caps the rendered width so long strings
// shrink to fit instead of overrunning (SvgText doesn't wrap).
export function MatchupLabel({children, x, y, size, max, weight = '900', fill = '#ffffff', spacing}) {
  return (
    <SvgText
      x={x}
      y={y}
      fill={fill}
      fontFamily={BROADCAST_BODY}
      fontWeight={weight}
      fontSize={size}
      textAnchor="middle"
      {...(spacing != null ? {letterSpacing: spacing} : null)}
      {...(max ? {textLength: max, lengthAdjust: 'spacingAndGlyphs'} : null)}>
      {String(children ?? '')}
    </SvgText>
  );
}
