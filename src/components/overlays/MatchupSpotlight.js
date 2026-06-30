import React from 'react';
import Svg, {Rect, Path, Line, Defs, LinearGradient, Stop, ClipPath} from 'react-native-svg';
import {AnimatedEntrance} from './anim';
import {MatchupImageSlot, MatchupLabel} from './matchupParts';

/**
 * MatchupSpotlight — full-frame "VS" card (Figma "Matchup 5" skin: dark card,
 * a header zone with pink→blue chevrons and a title, a centre divider, two photo
 * boxes with team names and a footer). Rebuilt from the flattened export so the
 * two picture boxes (imageA / imageB) and the text (header / subtitle / two names
 * / footer) are live. Like the other matchup cards the photos sit in bounded
 * boxes — not full-bleed — so they never slip behind the header, scrim or text.
 *
 * Native art is 1160×670; rendered at `width`, centred by the compositor.
 */
const VB_W = 1160;
const VB_H = 670;
// Centres of the two halves (divider at x=579).
const CX_A = (5 + 579) / 2;
const CX_B = (579 + 1155) / 2;
// Contained photo boxes, one per half, in the content area (between the header
// divider and the name row).
const BOX_A = {x: Math.round(CX_A - 137), y: 200, w: 274, h: 274};
const BOX_B = {x: Math.round(CX_B - 137), y: 200, w: 274, h: 274};
const PH = {bg: '#161616', stroke: '#3a3a3a', text: '#5170FE'};

export default function MatchupSpotlight({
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

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={26} style={{width}}>
      <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
        <Defs>
          <LinearGradient id="m5-bg" x1="576" y1="5" x2="576" y2="665" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#0c0c0c" />
            <Stop offset="1" stopColor="#1c1c1c" />
          </LinearGradient>
          <LinearGradient id="m5-wash" x1="1155" y1="0" x2="-76.874" y2="419.674" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#FF66C4" />
            <Stop offset="0.495" stopColor="#FF66C4" stopOpacity={0} />
            <Stop offset="1" stopColor="#5170FF" />
          </LinearGradient>
          <LinearGradient id="m5-head" x1="580" y1="97" x2="580" y2="9" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#1A1A1A" />
            <Stop offset="1" stopColor="#000000" />
          </LinearGradient>
          <LinearGradient id="m5-top" x1="5" y1="4" x2="1154" y2="4" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#FD64C2" />
            <Stop offset="1" stopColor="#4E6BF7" />
          </LinearGradient>
          <LinearGradient id="m5-title" x1="586" y1="41.25" x2="586" y2="67.792" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#ffffff" />
            <Stop offset="1" stopColor="#BCBCBC" />
          </LinearGradient>
          <LinearGradient id="m5-chevL" x1="388.5" y1="53" x2="412.5" y2="53" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#FE65C3" />
            <Stop offset="1" stopColor="#5170FE" />
          </LinearGradient>
          <LinearGradient id="m5-chevR" x1="781.5" y1="53" x2="757.5" y2="53" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#FE65C3" />
            <Stop offset="1" stopColor="#5170FE" />
          </LinearGradient>
          <LinearGradient id="m5-hdiv" x1="194" y1="100" x2="976" y2="100" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#ffffff" stopOpacity={0} />
            <Stop offset="0.505" stopColor="#ffffff" />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id="m5-vdiv" x1="580" y1="562" x2="580" y2="189" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#ffffff" stopOpacity={0} />
            <Stop offset="0.505" stopColor="#ffffff" />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </LinearGradient>
          <ClipPath id="m5-card">
            <Rect x={5} y={5} width={1150} height={660} rx={10} />
          </ClipPath>
        </Defs>

        {/* Card base + faint brand wash (behind everything, never tints photos) */}
        <Rect x={5} y={5} width={1150} height={660} rx={10} fill="url(#m5-bg)" />
        <Rect x={5} y={5} width={1150} height={660} fill="url(#m5-wash)" fillOpacity={0.18} clipPath="url(#m5-card)" />

        {/* Header zone: dark gradient top + strip, with the pink→blue top line */}
        <Rect x={5} y={5} width={1150} height={92} fill="url(#m5-head)" clipPath="url(#m5-card)" />
        <Rect x={5} y={100} width={1149} height={76} fill="#1A1A1A" />
        <Rect x={5} y={3} width={1149} height={2.5} fill="url(#m5-top)" clipPath="url(#m5-card)" />
        <Line x1={194} y1={99.5} x2={976} y2={99.5} stroke="url(#m5-hdiv)" strokeWidth={1} />

        {/* Header chevrons + title */}
        <Path d="M403.125 45.167 412.5 53.5l-9.375 8.334V45.167Z" fill="url(#m5-chevL)" />
        <Path d="M766.875 45.167 757.5 53.5l9.375 8.334V45.167Z" fill="url(#m5-chevR)" />
        <MatchupLabel x={585} y={62} size={30} max={320} weight="800" fill="url(#m5-title)" spacing={2}>{header}</MatchupLabel>
        <MatchupLabel x={580} y={147} size={24} max={760} weight="700" fill="#e2e2e2" spacing={2}>{subtitle}</MatchupLabel>

        {/* Photo boxes (contained, one per half) */}
        <MatchupImageSlot uri={imageA} {...BOX_A} rx={10} seed={labelA} ph={PH} />
        <MatchupImageSlot uri={imageB} {...BOX_B} rx={10} seed={labelB} ph={PH} />

        {/* Centre divider */}
        <Line x1={579} y1={189} x2={579} y2={562} stroke="url(#m5-vdiv)" strokeWidth={2} />

        {/* Team names + footer */}
        <MatchupLabel x={CX_A} y={528} size={44} max={520} weight="900" spacing={1}>{labelA}</MatchupLabel>
        <MatchupLabel x={CX_B} y={528} size={44} max={520} weight="900" spacing={1}>{labelB}</MatchupLabel>
        <MatchupLabel x={580} y={624} size={26} max={420} weight="800" spacing={1}>{footer}</MatchupLabel>

        {/* Border */}
        <Rect x={5} y={5} width={1150} height={660} rx={10} fill="none" stroke="#ffffff" strokeOpacity={0.12} strokeWidth={2} />
      </Svg>
    </AnimatedEntrance>
  );
}
