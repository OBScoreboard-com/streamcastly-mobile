import React from 'react';
import Svg, {Rect, Text as SvgText} from 'react-native-svg';

// A sponsor-logo placeholder: a wordmark pill. Sponsor slots that haven't been
// given a real logo show one of the SAMPLE_SPONSORS names here, so a sponsor
// bar / panel reads as a real sponsor graphic on add rather than an empty box.
export default function SampleSponsor({width = 132, height = 44, label = 'Yonex', style}) {
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={style}>
      <Rect x="1" y="1" width={width - 2} height={height - 2} rx={height / 2} fill="#ffffff" />
      <Rect x="1" y="1" width={width - 2} height={height - 2} rx={height / 2} fill="none" stroke="#d4d7de" strokeWidth="1.5" />
      <SvgText
        x={width / 2}
        y={height / 2 + height * 0.16}
        fill="#11151c"
        fontSize={height * 0.42}
        fontWeight="800"
        letterSpacing="0.5"
        textAnchor="middle">
        {label}
      </SvgText>
    </Svg>
  );
}
