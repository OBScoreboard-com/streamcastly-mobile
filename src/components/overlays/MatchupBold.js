import React from 'react';
import Svg, {
  Rect,
  Path,
  Line,
  Defs,
  LinearGradient,
  Stop,
  ClipPath,
  Image as SvgImage,
  Text as SvgText,
} from 'react-native-svg';
import {AnimatedEntrance} from './anim';
import {FONT_FAMILY} from '../../theme/fonts';

/**
 * MatchupBold — full-frame "VS" matchup card (Figma "Matchup — Bold" skin).
 *
 * Rebuilt from the flattened Figma export into a LIVE component: the baked
 * vector text is now editable `SvgText` (header / subtitle / two side labels /
 * footer) and the two baked picture panels are media-bound `SvgImage` slots
 * (imageA / imageB) that fall back to a lettered placeholder when empty — so the
 * card is branded the moment it's added and every string is user-editable.
 *
 * Native art is 1150×660; we render at `width` (height derived) and let the
 * compositor centre it, matching the other full-frame matchup cards.
 */
const VB_W = 1150;
const VB_H = 660;

// Left/right picture panels (from the original export's rects).
const PANEL_A = {x: 162, y: 224, w: 213, h: 213};
const PANEL_B = {x: 747, y: 224, w: 231, h: 213};

function initial(s) {
  const t = String(s || '').trim();
  return t ? t[0].toUpperCase() : '?';
}

// One picture slot: the user's media (cover-cropped) or a lettered placeholder.
function ImageSlot({uri, panel, seed}) {
  if (uri) {
    return (
      <SvgImage
        x={panel.x}
        y={panel.y}
        width={panel.w}
        height={panel.h}
        href={{uri}}
        preserveAspectRatio="xMidYMid slice"
      />
    );
  }
  return (
    <>
      <Rect
        x={panel.x}
        y={panel.y}
        width={panel.w}
        height={panel.h}
        rx={8}
        fill="#0a2550"
        stroke="#2a4a85"
        strokeWidth={2}
      />
      <SvgText
        x={panel.x + panel.w / 2}
        y={panel.y + panel.h / 2 + 26}
        fill="#7fa8e6"
        fontFamily={FONT_FAMILY}
        fontWeight="900"
        fontSize={84}
        textAnchor="middle">
        {initial(seed)}
      </SvgText>
    </>
  );
}

// Centred, single-line label. `max` caps the rendered width so long names shrink
// to fit instead of overrunning the panel (SvgText doesn't wrap).
function Label({children, x, y, size, max, weight = '900', fill = '#ffffff'}) {
  const text = String(children ?? '');
  return (
    <SvgText
      x={x}
      y={y}
      fill={fill}
      fontFamily={FONT_FAMILY}
      fontWeight={weight}
      fontSize={size}
      textAnchor="middle"
      {...(max ? {textLength: max, lengthAdjust: 'spacingAndGlyphs'} : null)}>
      {text}
    </SvgText>
  );
}

export default function MatchupBold({
  header = 'TODAY’S MATCHUP',
  subtitle = 'CHAMPIONSHIP SERIES',
  labelA = 'TEAM A',
  labelB = 'TEAM B',
  footer = 'TOURNAMENT FINALS',
  imageA = '',
  imageB = '',
  width = 720,
  animated = true,
}) {
  const height = Math.round((width * VB_H) / VB_W);
  // Centres of each half (divider sits at x=575.5).
  const cxA = PANEL_A.x + PANEL_A.w / 2;
  const cxB = PANEL_B.x + PANEL_B.w / 2;

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={26} style={{width}}>
      <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
        <Defs>
          <LinearGradient id="mb-top" x1="0" y1="0" x2="0" y2="105" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#121010" />
            <Stop offset="1" stopColor="#003273" />
          </LinearGradient>
          <LinearGradient id="mb-bottom" x1="0" y1="560" x2="0" y2="660" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#003273" />
            <Stop offset="1" stopColor="#121010" />
          </LinearGradient>
          <LinearGradient id="mb-sub" x1="575" y1="185" x2="575" y2="105" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#0A1D36" />
            <Stop offset="1" stopColor="#002657" />
          </LinearGradient>
          <LinearGradient id="mb-main" x1="575" y1="375" x2="575" y2="0" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#0A1D36" />
            <Stop offset="1" stopColor="#002657" />
          </LinearGradient>
          <LinearGradient id="mb-divider" x1="575" y1="201" x2="575" y2="540" gradientUnits="userSpaceOnUse">
            <Stop stopColor="#002557" />
            <Stop offset="0.503" stopColor="#ffffff" />
            <Stop offset="1" stopColor="#091D36" />
          </LinearGradient>
          <ClipPath id="mb-card">
            <Rect width={VB_W} height={VB_H} rx={15} />
          </ClipPath>
        </Defs>

        {/* Card body + bands */}
        <Rect width={VB_W} height={VB_H} rx={15} fill="#ffffff" />
        <Rect x={0} y={105} width={VB_W} height={80} fill="url(#mb-sub)" clipPath="url(#mb-card)" />
        <Rect x={0} y={185} width={VB_W} height={375} fill="url(#mb-main)" clipPath="url(#mb-card)" />
        {/* Rounded top + bottom bars (exact export geometry). */}
        <Path
          d="M0 30C0 15.858 0 8.787 4.393 4.393 8.787 0 15.858 0 30 0h1090c14.14 0 21.21 0 25.61 4.393C1150 8.787 1150 15.858 1150 30v75H0V30Z"
          fill="url(#mb-top)"
        />
        <Path
          d="M0 560h1150v70c0 14.142 0 21.213-4.39 25.607C1141.21 660 1134.14 660 1120 660H30c-14.142 0-21.213 0-25.607-4.393C0 651.213 0 644.142 0 630v-70Z"
          fill="url(#mb-bottom)"
        />

        {/* Centre divider */}
        <Line x1={575.5} y1={201} x2={575.5} y2={540} stroke="url(#mb-divider)" strokeWidth={1} />

        {/* Picture panels */}
        <ImageSlot uri={imageA} panel={PANEL_A} seed={labelA} />
        <ImageSlot uri={imageB} panel={PANEL_B} seed={labelB} />

        {/* Editable text */}
        <Label x={575} y={62} size={36} max={720} weight="800">{header}</Label>
        <Label x={575} y={152} size={26} max={520} weight="700" fill="#dbe6ff">{subtitle}</Label>
        <Label x={cxA} y={512} size={30} max={300}>{labelA}</Label>
        <Label x={cxB} y={512} size={30} max={300}>{labelB}</Label>
        <Label x={575} y={618} size={30} max={520} weight="800">{footer}</Label>
      </Svg>
    </AnimatedEntrance>
  );
}
