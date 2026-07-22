import React from 'react';
import Svg, {Circle, Ellipse, Line, Path, Rect} from 'react-native-svg';

// Hand-drawn line glyphs for the sports in the scoring registry. Lucide has no
// racket-sport set, so these follow the same visual language (1.75-ish stroke,
// round caps, single colour) so they sit naturally next to the lucide icons.
const S = {strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none'};

function Padel({color, sw}) {
  return (
    <>
      <Path
        d="M12 2.8c-3.9 0-6.8 2.9-6.8 6.5 0 2.4 1.2 4.3 2.9 5.4l.5 4.3c.1 1 .9 1.7 1.9 1.7h3c1 0 1.8-.7 1.9-1.7l.5-4.3c1.7-1.1 2.9-3 2.9-5.4 0-3.6-2.9-6.5-6.8-6.5Z"
        stroke={color}
        strokeWidth={sw}
        {...S}
      />
      <Circle cx={9.8} cy={7.6} r={0.55} fill={color} />
      <Circle cx={14.2} cy={7.6} r={0.55} fill={color} />
      <Circle cx={12} cy={9.8} r={0.55} fill={color} />
      <Circle cx={9.8} cy={12} r={0.55} fill={color} />
      <Circle cx={14.2} cy={12} r={0.55} fill={color} />
      <Circle cx={19.4} cy={19.4} r={1.9} stroke={color} strokeWidth={sw} {...S} />
    </>
  );
}

function Tennis({color, sw}) {
  return (
    <>
      <Ellipse cx={11} cy={8} rx={5.6} ry={6.4} stroke={color} strokeWidth={sw} {...S} transform="rotate(-18 11 8)" />
      <Line x1={12.9} y1={13.9} x2={15.6} y2={20.6} stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <Line x1={8.4} y1={5.2} x2={13.4} y2={11.2} stroke={color} strokeWidth={sw * 0.6} strokeLinecap="round" opacity={0.55} />
      <Line x1={13.4} y1={4.8} x2={8.6} y2={11.4} stroke={color} strokeWidth={sw * 0.6} strokeLinecap="round" opacity={0.55} />
      <Circle cx={18.9} cy={7.4} r={2} stroke={color} strokeWidth={sw} {...S} />
    </>
  );
}

function Badminton({color, sw}) {
  return (
    <>
      <Circle cx={12} cy={18.4} r={2.4} stroke={color} strokeWidth={sw} {...S} />
      <Path d="M9.9 16.6 5.6 5.4l4.1 2.1L12 3.4l2.3 4.1 4.1-2.1-4.3 11.2" stroke={color} strokeWidth={sw} {...S} />
      <Line x1={9.2} y1={9.1} x2={10.8} y2={16.1} stroke={color} strokeWidth={sw * 0.6} strokeLinecap="round" opacity={0.55} />
      <Line x1={14.8} y1={9.1} x2={13.2} y2={16.1} stroke={color} strokeWidth={sw * 0.6} strokeLinecap="round" opacity={0.55} />
    </>
  );
}

function Pickleball({color, sw}) {
  return (
    <>
      <Rect x={6} y={2.8} width={10.4} height={12.6} rx={4.6} stroke={color} strokeWidth={sw} {...S} />
      <Line x1={11.2} y1={15.4} x2={11.2} y2={20.4} stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <Circle cx={18.6} cy={18.6} r={2.2} stroke={color} strokeWidth={sw} {...S} />
      <Circle cx={18.6} cy={18.6} r={0.45} fill={color} />
    </>
  );
}

function TableTennis({color, sw}) {
  return (
    <>
      <Circle cx={11} cy={9.4} r={6.2} stroke={color} strokeWidth={sw} {...S} />
      <Line x1={13.4} y1={15.1} x2={16} y2={20.6} stroke={color} strokeWidth={sw} strokeLinecap="round" />
      <Circle cx={19.3} cy={6.3} r={1.7} stroke={color} strokeWidth={sw} {...S} />
    </>
  );
}

const GLYPHS = {
  padel: Padel,
  tennis: Tennis,
  badminton: Badminton,
  pickleball: Pickleball,
  tabletennis: TableTennis,
};

export default function SportGlyph({sport, size = 28, color = '#737373', strokeWidth = 1.75}) {
  const Glyph = GLYPHS[sport] || Padel;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Glyph color={color} sw={strokeWidth} />
    </Svg>
  );
}
