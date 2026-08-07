import React, { forwardRef } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect, Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { AnimatedEntrance } from '../overlays/anim';
import { resolveFontFamily } from '../overlays/overlayFonts';
import { Crest, mergeColors, toWebPointLabel } from './webBoardKit';

/**
 * TennisRadialBlue — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/tennis-radial-blue-svg.tsx).
 *
 * Layout (viewBox 626 × 144.47):
 *   y 0–35.47     notice banner (left 287.72px)
 *   y 35.47–89.47 player A row  | sets(430) | games(493) | points(550)
 *   y 89.47–90.47 divider
 *   y 90.47–144.47 player B row
 */
const VIEWBOX_W = 626;
const VIEWBOX_H = 144.47;
const ASPECT = VIEWBOX_W / VIEWBOX_H;

// The web's `.cls-3` rule: 30px Inter-Regular. Resolved through the shared
// font map so the name matches a bundled file on both platforms.
const FONT = resolveFontFamily('Inter-Regular', 400);
const FONT_SIZE = 30;
const NOTICE_FONT_SIZE = 24.26;

const ROW_A_Y = 73.38;
const ROW_B_Y = 128;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#3b367e',
  c2: '#ffffff',
  c3: '#3fcdd5',
  c4: '#3b2978',
  c5: '#4ac3c6',
  c6: '#ffffff',
  c14: '#ffffff',
  c15: '#ffffff',
  c16: '#ffffff',
  c17: '#ffffff',
  c18: '#ffffff',
};

const COLOR_LABELS = {
  c1: 'Notice Background',
  c2: 'Notice Text',
  c3: 'Background Gradient Start',
  c4: 'Background Gradient End',
  c5: 'Games Background',
  c6: 'Server Indicator',
  c14: 'Player A Text',
  c15: 'Player B Text',
  c16: 'Sets Text',
  c17: 'Games Text',
  c18: 'Points Text',
};

const COLOR_GROUPS = {
  Notice: ['c1', 'c2'],
  Background: ['c3', 'c4'],
  Games: ['c5', 'c17'],
  Players: ['c14', 'c15'],
  Text: ['c16', 'c18'],
  Indicator: ['c6'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const TennisRadialBlue = forwardRef(function TennisRadialBlue(
  {
    teamA = 'Player A',
    teamB = 'Player B',
    pointsA = '0',
    pointsB = '0',
    gamesA = 0,
    gamesB = 0,
    setsA = 0,
    setsB = 0,
    servingTeam = null,
    flagA = null,
    flagB = null,
    logoA = null,
    logoB = null,
    notice = '',
    showNotice = false,
    colors = null,
    width = 480,
    animated = true,
  },
  ref,
) {
  const height = width / ASPECT;
  const c = mergeColors(DEFAULT_COLORS, colors);

  const gamesBackground = c.c5;
  const indicatorColor = c.c6;
  // Hardcoded in the web component, not a slot.
  const dividerColor = '#ffffff';

  const noticeVisible = showNotice && !!notice;

  // All four gradients share one geometry; only their stops differ, and the
  // web gives sets and points their own slots-in-waiting (both currently the
  // board gradient), so they are declared separately here too.
  const grad = (id, from, to) => (
    <LinearGradient
      id={id}
      gradientUnits="userSpaceOnUse"
      gradientTransform="matrix(1 0 0 -1 0 180.94)"
      x1={42.1}
      y1={178.43}
      x2={565.26}
      y2={9.53}>
      <Stop offset={0} stopColor={from} />
      <Stop offset={1} stopColor={to} />
    </LinearGradient>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{ width, height }}>
      <View ref={ref} style={{ width, height }} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          <Defs>
            {grad('trb-a', c.c3, c.c4)}
            {grad('trb-b', c.c3, c.c4)}
            {grad('trb-sets', c.c3, c.c4)}
            {grad('trb-points', c.c3, c.c4)}
          </Defs>

          {noticeVisible ? (
            <>
              <Path d="M0 0h287.72v35.47H0z" fill={c.c1} />
              <SvgText
                x={140}
                y={26.43}
                fill={c.c2}
                fontFamily={FONT}
                fontSize={NOTICE_FONT_SIZE}
                textAnchor="middle">
                {notice}
              </SvgText>
            </>
          ) : null}

          {/* Rows and the three score columns */}
          <Rect x={0} y={35.47} width={626} height={54} fill="url(#trb-a)" />
          <Rect x={0} y={90.47} width={626} height={54} fill="url(#trb-b)" />
          <Rect x={430} y={35.47} width={50} height={109} fill="url(#trb-sets)" />
          <Rect x={493} y={35.47} width={50} height={109} fill={gamesBackground} />
          <Rect x={550} y={35.47} width={70} height={109} fill="url(#trb-points)" />
          <Path d="M0 89.47h626v1H0z" fill={dividerColor} />

          <Crest mark={flagA || logoA} x={20} y={41.47} size={42} />
          <Crest mark={flagB || logoB} x={20} y={96.47} size={42} />

          {/* Names */}
          <SvgText x={70} y={ROW_A_Y} fill={c.c14} fontFamily={FONT} fontSize={FONT_SIZE}>
            {teamA}
          </SvgText>
          <SvgText x={70} y={ROW_B_Y} fill={c.c15} fontFamily={FONT} fontSize={FONT_SIZE}>
            {teamB}
          </SvgText>

          {/* Sets — start-anchored in the web art, and the two rows use
              very slightly different x values (449.1 / 448.83). Kept as-is. */}
          <SvgText x={449.1} y={ROW_A_Y} fill={c.c16} fontFamily={FONT} fontSize={FONT_SIZE}>
            {String(setsA)}
          </SvgText>
          <SvgText x={448.83} y={ROW_B_Y} fill={c.c16} fontFamily={FONT} fontSize={FONT_SIZE}>
            {String(setsB)}
          </SvgText>

          {/* Games and points — centred */}
          <SvgText x={517} y={ROW_A_Y} fill={c.c17} fontFamily={FONT} fontSize={FONT_SIZE} textAnchor="middle">
            {String(gamesA)}
          </SvgText>
          <SvgText x={517} y={ROW_B_Y} fill={c.c17} fontFamily={FONT} fontSize={FONT_SIZE} textAnchor="middle">
            {String(gamesB)}
          </SvgText>
          <SvgText x={585} y={ROW_A_Y} fill={c.c18} fontFamily={FONT} fontSize={FONT_SIZE} textAnchor="middle">
            {toWebPointLabel(pointsA)}
          </SvgText>
          <SvgText x={585} y={ROW_B_Y} fill={c.c18} fontFamily={FONT} fontSize={FONT_SIZE} textAnchor="middle">
            {toWebPointLabel(pointsB)}
          </SvgText>

          {/* Serve arrow — one row or the other */}
          {servingTeam ? (
            <Path
              d={servingTeam === 'A' ? 'M14 62.47l-9-9v18l9-9Z' : 'M14 117.47l-9-9v18l9-9Z'}
              fill={indicatorColor}
            />
          ) : null}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default TennisRadialBlue;
