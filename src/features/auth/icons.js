import React from 'react';
import Svg, {Path, Circle, Rect, Line} from 'react-native-svg';

// Tiny inline SVG icon set used by the auth screens. Keeps the bundle lean
// (no vector-icons font dependency) and lets each glyph be theme-coloured.
// All icons render at the requested `size` and inherit `color`.

export function MailIcon({size = 18, color = '#737373'}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3} y={5} width={18} height={14} rx={2} stroke={color} strokeWidth={1.6} />
      <Path d="M3.5 6.5 L12 13 L20.5 6.5" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function LockIcon({size = 18, color = '#737373'}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={4.5} y={10.5} width={15} height={10} rx={2} stroke={color} strokeWidth={1.6} />
      <Path d="M7.5 10.5 V7.5 a4.5 4.5 0 0 1 9 0 V10.5" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

export function EyeIcon({size = 18, color = '#737373'}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2.5 12 C5 7 8.5 5 12 5 s7 2 9.5 7 C19 17 15.5 19 12 19 s-7-2-9.5-7Z"
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={1.6} />
    </Svg>
  );
}

export function EyeOffIcon({size = 18, color = '#737373'}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 12 C5 8 8.5 6 12 6 s7 2 9 6"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Path
        d="M21 12 C19 16 15.5 18 12 18 s-7-2-9-6"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Line x1={4} y1={4} x2={20} y2={20} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

export function GoogleGIcon({size = 18}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        fill="#FFC107"
        d="M43.6 20.5H42V20.4H24v7.2h11.3c-1.5 4.2-5.5 7.2-11.3 7.2-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.1-5.1C33.5 5.1 29 3.2 24 3.2 12.5 3.2 3.2 12.5 3.2 24S12.5 44.8 24 44.8c11.5 0 20.6-8.3 20.6-20.8 0-1.2-.1-2.3-.4-3.5z"
      />
      <Path
        fill="#FF3D00"
        d="M5.3 14.7l5.9 4.3C12.7 15.2 18 12 24 12c3 0 5.8 1.1 7.9 3l5.1-5.1C33.5 5.1 29 3.2 24 3.2c-7.6 0-14.2 4.3-17.7 11.5z"
      />
      <Path
        fill="#4CAF50"
        d="M24 44.8c4.9 0 9.3-1.9 12.6-4.9l-5.8-4.9c-1.9 1.5-4.3 2.5-6.8 2.5-5.7 0-10.6-3.6-12.4-8.7l-5.9 4.5c3.4 7.3 10.1 11.5 18.3 11.5z"
      />
      <Path
        fill="#1976D2"
        d="M43.6 20.5H42V20.4H24v7.2h11.3c-.7 2-2 3.8-3.7 5l5.8 4.9c-.4.4 6.2-4.6 6.2-13.5 0-1.2-.1-2.3-.4-3.5z"
      />
    </Svg>
  );
}

// Stylised brand mark — a padel-ball-like circle with two crossing strings,
// rendered inside a coloured disc. Use `tint` for the disc background and
// `glyph` for the line/ball colour.
export function PadelMark({size = 56, tint, glyph}) {
  const r = size / 2;
  return (
    <Svg width={size} height={size} viewBox="0 0 56 56">
      <Circle cx={28} cy={28} r={r} fill={tint} />
      <Circle cx={28} cy={28} r={11} stroke={glyph} strokeWidth={2.2} fill="none" />
      <Path d="M20 28 H36" stroke={glyph} strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M28 20 V36" stroke={glyph} strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M22.3 22.3 L33.7 33.7" stroke={glyph} strokeWidth={1.2} strokeLinecap="round" opacity={0.6} />
      <Path d="M33.7 22.3 L22.3 33.7" stroke={glyph} strokeWidth={1.2} strokeLinecap="round" opacity={0.6} />
    </Svg>
  );
}
