import React from 'react';
import Svg, {Rect, Defs, LinearGradient, Stop} from 'react-native-svg';
import {AnimatedEntrance} from './anim';
import {MatchupImageSlot, MatchupLabel} from './matchupParts';

/**
 * MatchupClassic — full-frame "VS" card (Figma "Matchup — Classic" skin: dark
 * charcoal card, rounded header/footer pills, two stadium-oval portrait panels).
 * Rebuilt from the flattened export so text (header / labels / footer) and the
 * two picture panels (imageA / imageB) are live, with lettered fallbacks.
 *
 * Native art is 1168×755; rendered at `width`, centred by the compositor.
 */
const VB_W = 1168;
const VB_H = 755;
// Portrait panels sit inside the two ovals (centres x=309 / x=859, cy=355).
const PANEL_A = {x: 220, y: 266, w: 178, h: 178};
const PANEL_B = {x: 770, y: 266, w: 178, h: 178};
const PH = {bg: '#2b2b2b', stroke: '#3c3c3c', text: '#8a8a8a'};

export default function MatchupClassic({
  header = 'TODAY’S MATCHUP',
  labelA = 'TEAM A',
  labelB = 'TEAM B',
  footer = 'TOURNAMENT FINALS',
  imageA = '',
  imageB = '',
  width = 720,
  animated = true,
}) {
  const height = Math.round((width * VB_H) / VB_W);

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={26} style={{width}}>
      <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
        <Defs>
          <LinearGradient id="mc-card" x1="588" y1="5" x2="588" y2="741" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#000000" />
            <Stop offset="1" stopColor="#1C1C1C" />
          </LinearGradient>
          <LinearGradient id="mc-oval" x1="309" y1="245" x2="309" y2="465" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#353535" />
            <Stop offset="1" stopColor="#282828" />
          </LinearGradient>
        </Defs>

        {/* Card body + border */}
        <Rect x={9} y={5} width={1150} height={737} rx={24} fill="#1A1A1A" />
        <Rect x={9} y={5} width={1150} height={737} rx={24} fill="url(#mc-card)" />
        <Rect
          x={9}
          y={5}
          width={1150}
          height={737}
          rx={24}
          fill="none"
          stroke="#282828"
          strokeWidth={10}
          strokeLinejoin="round"
        />

        {/* Header pill */}
        <Rect x={309} y={132} width={550} height={60} rx={30} fill="#353535" />

        {/* Two ovals + portraits */}
        <Rect x={105} y={245} width={408} height={220} rx={100} fill="url(#mc-oval)" />
        <Rect x={107.5} y={247.5} width={403} height={215} rx={97.5} fill="none" stroke="#3C3C3C" strokeWidth={5} />
        <Rect x={655} y={245} width={408} height={220} rx={100} fill="url(#mc-oval)" />
        <Rect x={657.5} y={247.5} width={403} height={215} rx={97.5} fill="none" stroke="#3C3C3C" strokeWidth={5} />
        <MatchupImageSlot uri={imageA} {...PANEL_A} rx={89} seed={labelA} ph={PH} />
        <MatchupImageSlot uri={imageB} {...PANEL_B} rx={89} seed={labelB} ph={PH} />

        {/* Footer pill */}
        <Rect x={260} y={585} width={647} height={86} rx={43} fill="#353535" />

        {/* Text */}
        <MatchupLabel x={584} y={173} size={32} max={500} weight="800">{header}</MatchupLabel>
        <MatchupLabel x={584} y={372} size={70} weight="900" spacing={2}>VS</MatchupLabel>
        <MatchupLabel x={309} y={528} size={34} max={360}>{labelA}</MatchupLabel>
        <MatchupLabel x={859} y={528} size={34} max={360}>{labelB}</MatchupLabel>
        <MatchupLabel x={584} y={642} size={40} max={580} weight="800">{footer}</MatchupLabel>
      </Svg>
    </AnimatedEntrance>
  );
}
