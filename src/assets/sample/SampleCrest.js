import React from 'react';
import Svg, {Defs, LinearGradient, Stop, Path, Text as SvgText} from 'react-native-svg';

// A neutral team crest placeholder: a shield with a monogram initial. Vector so
// it scales crisply at any board size. `seed` (team name) picks the initial +
// a stable hue, so Team A and Team B read as distinct, consistent crests.
const HUES = ['#1565C0', '#C62828', '#2E7D32', '#6A1B9A', '#00838F', '#EF6C00'];

function hueFor(seed = '') {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h + seed.charCodeAt(i)) % HUES.length;
  return HUES[h];
}

export default function SampleCrest({size = 64, seed = 'A', style}) {
  const initial = (seed || '?').trim().slice(0, 1).toUpperCase();
  const base = hueFor(seed);
  const id = `cg-${initial}-${base.slice(1)}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" style={style}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={base} stopOpacity="1" />
          <Stop offset="1" stopColor="#0c0f14" stopOpacity="1" />
        </LinearGradient>
      </Defs>
      <Path
        d="M32 3 L57 11 V32 C57 47 46 56 32 61 C18 56 7 47 7 32 V11 Z"
        fill={`url(#${id})`}
        stroke="#ffffff"
        strokeOpacity="0.85"
        strokeWidth="2"
      />
      <SvgText
        x="32"
        y="40"
        fill="#ffffff"
        fontSize="26"
        fontWeight="800"
        textAnchor="middle">
        {initial}
      </SvgText>
    </Svg>
  );
}
