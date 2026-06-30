import React from 'react';
import Svg, {Circle, Path, Text as SvgText} from 'react-native-svg';

// A tournament / federation logo placeholder: an emblem ring with a shuttle
// mark and a short label. Tournament-logo slots show this until real branding
// is picked, so title cards / match cards look officially branded on add.
export default function SampleTournament({size = 72, label = 'WT', style}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" style={style}>
      <Circle cx="36" cy="36" r="33" fill="#0c1118" stroke="#e8b730" strokeWidth="3" />
      <Circle cx="36" cy="36" r="24" fill="none" stroke="#e8b730" strokeWidth="1.5" strokeOpacity="0.5" />
      {/* shuttle */}
      <Path d="M36 18 L44 44 H28 Z" fill="#ffffff" />
      <Circle cx="36" cy="46" r="5" fill="#e8b730" />
      <SvgText x="36" y="64" fill="#e8b730" fontSize="11" fontWeight="800" letterSpacing="1" textAnchor="middle">
        {label}
      </SvgText>
    </Svg>
  );
}
