import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {
  Path,
  Defs,
  LinearGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {Crest, mergeColors, toWebPointLabel} from './webBoardKit';

/**
 * TennisPurple — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/tennis-purple-svg.tsx).
 *
 * Geometry, gradients, type sizes and baselines are copied from the web SVG.
 * The differences are the ones React Native forces (see TennisBlueScoreboard
 * for the same notes): the web's `.cls-4` CSS class is resolved to explicit
 * props, and its per-element sliders become one `AnimatedEntrance`.
 *
 * Layout (viewBox 626 × 151):
 *   y 0–41    notice banner (left 272px)
 *   y 41–95   player A row     | sets | games | points
 *   y 95–97   divider
 *   y 97–151  player B row     | sets | games | points
 */
const VIEWBOX_W = 626;
const VIEWBOX_H = 151;
const ASPECT = VIEWBOX_W / VIEWBOX_H;

/**
 * The web sets `font-family: Arial-BoldMT, Arial`. Arial is a system face on
 * iOS; Android has no Arial and substitutes Roboto, which is the same class of
 * bold grotesque and the closest match available without licensing Arial. This
 * is the one place the two platforms can differ slightly.
 */
const FONT = 'Arial';
const FONT_WEIGHT = '700';
const FONT_SIZE = 30;
const NOTICE_FONT_SIZE = 26.66;

// Baselines from the source art. Row A and row B differ by 56px.
const ROW_A_Y = 78.26;
const ROW_B_Y = 134.26;
const SETS_X = 454;
const GAMES_X = 517.3;
const POINTS_X = 587;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#351837',
  c2: '#ffffff',
  c3: '#3a1639',
  c4: '#772675',
  c5: '#db1c3d',
  c6: '#db1c3d',
  c9: '#ffffff',
  c10: '#ffffff',
  c13: '#ffffff',
  c14: '#ffffff',
  c17: '#ffffff',
};

const COLOR_LABELS = {
  c1: 'Notice Background',
  c2: 'Notice Text',
  c3: 'Background Gradient Start',
  c4: 'Background Gradient End',
  c5: 'Games Background',
  c6: 'Server Indicator',
  c9: 'Player A Text',
  c10: 'Player B Text',
  c13: 'Sets Text',
  c14: 'Games Text',
  c17: 'Points Text',
};

const COLOR_GROUPS = {
  Notice: ['c1', 'c2'],
  Background: ['c3', 'c4'],
  Games: ['c5', 'c14'],
  Players: ['c9', 'c10'],
  Text: ['c13', 'c17'],
  Indicator: ['c6'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const TennisPurple = forwardRef(function TennisPurple(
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

  const noticeBackground = c.c1;
  const noticeText = c.c2;
  const boardGradientStart = c.c3;
  const boardGradientEnd = c.c4;
  const gamesBackground = c.c5;
  const indicatorColor = c.c6;
  const playerAText = c.c9;
  const playerBText = c.c10;
  const setsText = c.c13;
  const gamesText = c.c14;
  const pointsText = c.c17;
  // Hardcoded in the web component, not a slot.
  const dividerColor = '#ffffff';

  const crestA = flagA || logoA;
  const crestB = flagB || logoB;
  const noticeVisible = showNotice && !!notice;

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          <Defs>
            {/* Both rows share one gradient pair, flipped by the art's own
                gradientTransform. The web also declares 'sets' and 'points'
                gradients but never references them, so they are omitted. */}
            <LinearGradient
              id="tp-player-a"
              gradientUnits="userSpaceOnUse"
              gradientTransform="matrix(1 0 0 -1 0 194)"
              x1={5.53}
              y1={115.54}
              x2={619.6}
              y2={136.44}>
              <Stop offset={0} stopColor={boardGradientStart} />
              <Stop offset={1} stopColor={boardGradientEnd} />
            </LinearGradient>
            <LinearGradient
              id="tp-player-b"
              gradientUnits="userSpaceOnUse"
              gradientTransform="matrix(1 0 0 -1 0 194)"
              x1={-40.83}
              y1={142.74}
              x2={467.89}
              y2={38.16}>
              <Stop offset={0} stopColor={boardGradientStart} />
              <Stop offset={1} stopColor={boardGradientEnd} />
            </LinearGradient>
          </Defs>

          {/* Notice banner */}
          {noticeVisible ? (
            <>
              <Path d="M0 0h272v43H0z" fill={noticeBackground} />
              <SvgText
                x={135}
                y={30.29}
                fill={noticeText}
                fontFamily={FONT}
                fontWeight={FONT_WEIGHT}
                fontSize={NOTICE_FONT_SIZE}
                textAnchor="middle">
                {notice}
              </SvgText>
            </>
          ) : null}

          {/* Rows (B first, matching the web's paint order), games column, divider */}
          <Path d="M0 97h626v54H0z" fill="url(#tp-player-b)" />
          <Path d="M0 41h626v54H0z" fill="url(#tp-player-a)" />
          <Path d="M487 41h60v110h-60z" fill={gamesBackground} />
          <Path d="M0 95h626v2H0z" fill={dividerColor} />

          <Crest mark={crestA} x={16} y={48} size={40} />
          <Crest mark={crestB} x={16} y={104} size={40} />

          {/* Names */}
          <SvgText x={66} y={ROW_A_Y} fill={playerAText} fontFamily={FONT} fontWeight={FONT_WEIGHT} fontSize={FONT_SIZE}>
            {teamA}
          </SvgText>
          <SvgText x={66} y={ROW_B_Y} fill={playerBText} fontFamily={FONT} fontWeight={FONT_WEIGHT} fontSize={FONT_SIZE}>
            {teamB}
          </SvgText>

          {/* Sets / games / points — all centred in their columns */}
          <SvgText x={SETS_X} y={ROW_A_Y} fill={setsText} fontFamily={FONT} fontWeight={FONT_WEIGHT} fontSize={FONT_SIZE} textAnchor="middle">
            {String(setsA)}
          </SvgText>
          <SvgText x={SETS_X} y={ROW_B_Y} fill={setsText} fontFamily={FONT} fontWeight={FONT_WEIGHT} fontSize={FONT_SIZE} textAnchor="middle">
            {String(setsB)}
          </SvgText>
          <SvgText x={GAMES_X} y={ROW_A_Y} fill={gamesText} fontFamily={FONT} fontWeight={FONT_WEIGHT} fontSize={FONT_SIZE} textAnchor="middle">
            {String(gamesA)}
          </SvgText>
          <SvgText x={GAMES_X} y={ROW_B_Y} fill={gamesText} fontFamily={FONT} fontWeight={FONT_WEIGHT} fontSize={FONT_SIZE} textAnchor="middle">
            {String(gamesB)}
          </SvgText>
          <SvgText x={POINTS_X} y={ROW_A_Y} fill={pointsText} fontFamily={FONT} fontWeight={FONT_WEIGHT} fontSize={FONT_SIZE} textAnchor="middle">
            {toWebPointLabel(pointsA)}
          </SvgText>
          <SvgText x={POINTS_X} y={ROW_B_Y} fill={pointsText} fontFamily={FONT} fontWeight={FONT_WEIGHT} fontSize={FONT_SIZE} textAnchor="middle">
            {toWebPointLabel(pointsB)}
          </SvgText>

          {/* Serve arrow — one row or the other, never both */}
          {servingTeam ? (
            <Path
              d={servingTeam === 'A' ? 'M10 68 0 58v20l10-10Z' : 'M10 124 0 114v20l10-10Z'}
              fill={indicatorColor}
            />
          ) : null}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default TennisPurple;
