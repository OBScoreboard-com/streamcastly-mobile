import React from 'react';
import Svg, {
  Rect,
  Path,
  Ellipse,
  G,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  Pattern,
  ClipPath,
} from 'react-native-svg';
import {AnimatedEntrance} from './anim';
import {MatchupImageSlot, MatchupLabel} from './matchupParts';

/**
 * MatchupPro — full-frame "VS" card (Figma "Matchup — Pro" skin: black card,
 * neon border, a translucent grid band with purple/green glows, a chevron header
 * bar and a neon-underlined footer bar). Rebuilt from the flattened export so the
 * text (header / subtitle / footer) and the two picture panels (imageA / imageB)
 * are live, with lettered fallbacks.
 *
 * Faithful to the export's sections and colours, with two unavoidable swaps for
 * react-native-svg: the signature grid is one tiled <Pattern> instead of the
 * export's hundreds of squares, and the neon glows use radial gradients because
 * RN-SVG drops the Gaussian-blur filters. Native art is 1160×670.
 */
const VB_W = 1160;
const VB_H = 670;
const PANEL_A = {x: 175, y: 227, w: 216, h: 216};
const PANEL_B = {x: 735, y: 233, w: 262, h: 215};
const PH = {bg: '#101010', stroke: '#2a2a2a', text: '#07F49E'};
const CELL = 11.905; // grid tile size from the export

export default function MatchupPro({
  header = 'TODAY’S MATCHUP',
  subtitle = 'CHAMPIONSHIP SERIES',
  labelA = 'TEAM A',
  labelB = 'TEAM B',
  footer = 'TOURNAMENT FINAL',
  imageA = '',
  imageB = '',
  width = 720,
  animated = true,
}) {
  const height = Math.round((width * VB_H) / VB_W);
  // Name boxes: the row between the y=478.5 and y=555.5 dividers, split by the
  // vertical divider at x=576.5. Names sit centred in each cell.
  const cxA = (5 + 576.5) / 2;
  const cxB = (576.5 + 1155) / 2;
  const nameY = 528;

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={26} style={{width}}>
      <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
        <Defs>
          <LinearGradient id="mp-border" x1="1155" y1="5" x2="-52" y2="533" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#ffffff" stopOpacity={0.05} />
            <Stop offset="0.25" stopColor="#ffffff" stopOpacity={0.5} />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity={0.75} />
            <Stop offset="0.75" stopColor="#ffffff" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id="mp-header" x1="340" y1="77" x2="826" y2="77" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#000000" />
            <Stop offset="1" stopColor="#1C1C1C" />
          </LinearGradient>
          <LinearGradient id="mp-headerEdge" x1="334" y1="108" x2="345" y2="-3" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#07F49E" />
            <Stop offset="1" stopColor="#864DD1" />
          </LinearGradient>
          <LinearGradient id="mp-chev" x1="367" y1="69.7" x2="367" y2="84.3" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#ffffff" />
            <Stop offset="1" stopColor="#999999" />
          </LinearGradient>
          <LinearGradient id="mp-footer" x1="414" y1="605" x2="746" y2="605" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#171717" />
            <Stop offset="1" stopColor="#000000" />
          </LinearGradient>
          <LinearGradient id="mp-neon" x1="746" y1="605" x2="414" y2="605" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#42047E" />
            <Stop offset="1" stopColor="#07F49E" />
          </LinearGradient>
          <RadialGradient id="mp-glowP">
            <Stop stopColor="#42047E" stopOpacity={0.85} />
            <Stop offset="1" stopColor="#42047E" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="mp-glowG">
            <Stop stopColor="#07F49E" stopOpacity={0.7} />
            <Stop offset="1" stopColor="#07F49E" stopOpacity={0} />
          </RadialGradient>
          <Pattern id="mp-grid" x={0} y={0} width={CELL} height={CELL} patternUnits="userSpaceOnUse">
            <Rect width={CELL} height={CELL} fill="none" stroke="#ffffff" strokeOpacity={0.12} strokeWidth={0.5} />
          </Pattern>
          <ClipPath id="mp-card">
            <Rect x={5} y={5} width={1150} height={660} rx={10} />
          </ClipPath>
          <ClipPath id="mp-band">
            <Rect x={5} y={77} width={1150} height={528} />
          </ClipPath>
        </Defs>

        {/* Card */}
        <Rect x={5} y={5} width={1150} height={660} rx={10} fill="#000000" />

        {/* Translucent band: tint, neon glows, then the grid overlay */}
        <G clipPath="url(#mp-band)">
          <Rect x={5} y={77} width={1150} height={528} fill="#ffffff" fillOpacity={0.06} />
          <Ellipse cx={580} cy={369} rx={127} ry={119} fill="url(#mp-glowP)" />
          <Ellipse cx={1098} cy={365} rx={184} ry={172} fill="url(#mp-glowP)" />
          <Ellipse cx={195} cy={356} rx={149} ry={140} fill="url(#mp-glowG)" />
          <Rect x={5} y={77} width={1150} height={528} fill="url(#mp-grid)" />
        </G>
        <Rect x={5} y={77} width={1150} height={528} fill="none" stroke="#ffffff" strokeOpacity={0.25} strokeWidth={1.5} />

        {/* Picture panels */}
        <MatchupImageSlot uri={imageA} {...PANEL_A} rx={4} seed={labelA} ph={PH} />
        <MatchupImageSlot uri={imageB} {...PANEL_B} rx={4} seed={labelB} ph={PH} />

        {/* Section divider lines */}
        <Path
          d="M5 179.5h1150M5 478.5h1150M5 555.5h1150M576.5 558V177"
          stroke="#ffffff"
          strokeOpacity={0.22}
          strokeWidth={3}
        />

        {/* Header bar + neon edge + chevrons */}
        <Path d="M334 46H826V108H334V46Z" fill="url(#mp-header)" stroke="url(#mp-headerEdge)" strokeWidth={1} />
        <Path d="M363.583 69.708 370.875 77l-7.292 7.291V69.708Z" fill="url(#mp-chev)" />
        <Path d="M796.417 69.708 789.125 77l7.292 7.291V69.708Z" fill="url(#mp-chev)" />

        {/* Footer bar + neon underline */}
        <Path d="M414 583H746V627H414V583Z" fill="url(#mp-footer)" />
        <Rect x={414} y={627} width={332} height={3} fill="url(#mp-neon)" />

        {/* Neon outer border */}
        <Rect x={4.5} y={4.5} width={1151} height={661} rx={10} fill="none" stroke="url(#mp-border)" strokeWidth={2} />

        {/* Editable text */}
        <MatchupLabel x={580} y={89} size={34} max={460} weight="800" spacing={1}>{header}</MatchupLabel>
        <MatchupLabel x={580} y={151} size={26} max={520} weight="700" fill="#d7d7d7" spacing={1}>{subtitle}</MatchupLabel>
        {/* Team names — centred in the two name boxes (478.5–555.5 row) */}
        <MatchupLabel x={cxA} y={nameY} size={40} max={520} weight="900" spacing={1}>{labelA}</MatchupLabel>
        <MatchupLabel x={cxB} y={nameY} size={40} max={520} weight="900" spacing={1}>{labelB}</MatchupLabel>
        <MatchupLabel x={580} y={614} size={24} max={300} weight="800" spacing={1}>{footer}</MatchupLabel>
      </Svg>
    </AnimatedEntrance>
  );
}
