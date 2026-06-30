import React from 'react';
import Svg, {Defs, LinearGradient, Stop, Rect, Circle, Path} from 'react-native-svg';

// A neutral player-photo placeholder: a head-and-shoulders silhouette on a
// gradient card. Used by player-intro / match-card slots until a real photo is
// picked, so those overlays never show an empty headshot box.
export default function SamplePlayer({width = 160, height = 200, style}) {
  const id = 'sp-bg';
  return (
    <Svg width={width} height={height} viewBox="0 0 160 200" style={style}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2b3140" />
          <Stop offset="1" stopColor="#12151c" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="160" height="200" rx="10" fill={`url(#${id})`} />
      {/* shoulders */}
      <Path d="M30 200 V168 C30 138 56 124 80 124 C104 124 130 138 130 168 V200 Z" fill="#566076" />
      {/* head */}
      <Circle cx="80" cy="84" r="34" fill="#6b7689" />
    </Svg>
  );
}
