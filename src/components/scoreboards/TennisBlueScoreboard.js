import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Rect, Path, Circle, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {Crest, mergeColors, toWebPointLabel} from './webBoardKit';

/**
 * TennisBlueScoreboard — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/tennis-blue-scoreboard-svg.tsx).
 *
 * Geometry, type sizes and baselines are copied verbatim from the web SVG so
 * the two render identically; the only deliberate differences are the ones
 * React Native forces:
 *
 *  - The web styles text through a `<style>` block of CSS classes (`.cls-4`
 *    etc.). react-native-svg has no CSS cascade, so those classes are resolved
 *    to explicit props here — all of them were the same rule: 28px
 *    Roboto-Medium, weight 500.
 *  - The web animates in with `<SlideRight>` / `<FadeIn>` per element. Mobile
 *    uses one `AnimatedEntrance`, matching the other boards in this folder.
 *
 * Layout (viewBox 354 × 108):
 *   y 0–27    notice banner (left 146px)
 *   y 27–108  board: accent rail | name rows | sets | games | points
 */
const VIEWBOX_W = 354;
const VIEWBOX_H = 108;
const ASPECT = VIEWBOX_W / VIEWBOX_H;

// The web's `.cls-3/.cls-4/.cls-7` all resolve to this one rule.
const FONT = 'Roboto-Medium';
const FONT_SIZE = 28;
const FONT_WEIGHT = '500';
const NOTICE_FONT_SIZE = 17.1;

// Baselines from the source art. Row A and row B differ by 41px.
const ROW_A_Y = 57.882;
const ROW_B_Y = 98.882;

/**
 * Colour slots, lifted from the web registry entry (lib/games.ts) so the labels,
 * groupings and defaults are the ones the web already ships. The component reads
 * them through the same `?? fallback` chain the web uses, which is why c9/c10/c13
 * fall back to their row-A counterparts.
 */
const DEFAULT_COLORS = {
  c1: '#ffffff',
  c2: '#3065c1',
  c3: '#3065c1',
  c4: '#071635',
  c5: '#ffffff',
  c6: '#ffffff',
  c7: '#071635',
  c8: '#071635',
  c9: '#3065c1',
  c10: '#ffffff',
  c11: '#ffffff',
  c12: '#3065c1',
  c13: '#ffffff',
};

const COLOR_LABELS = {
  c1: 'Player A Background',
  c2: 'Player A Text',
  c3: 'Games Background',
  c4: 'Notice Background',
  c5: 'Sets Text',
  c6: 'Games Text',
  c7: 'Points Text',
  c8: 'Sets Background',
  c9: 'Player B Text',
  c10: 'Points Background',
  c11: 'Notice Text',
  c12: 'Server Indicator',
  c13: 'Player B Background',
};

const COLOR_GROUPS = {
  Notice: ['c4', 'c11'],
  'Player A': ['c1', 'c2'],
  'Player B': ['c13', 'c9'],
  Sets: ['c8', 'c5'],
  Games: ['c3', 'c6'],
  Points: ['c10', 'c7'],
  Indicator: ['c12'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const TennisBlueScoreboard = forwardRef(function TennisBlueScoreboard(
  {
    teamA = 'Player A',
    teamB = 'Player B',
    // Current-game points ('0' / '15' / '40' / 'Ad'), already display-formatted.
    pointsA = '0',
    pointsB = '0',
    // Games in the current set, and sets won.
    gamesA = 0,
    gamesB = 0,
    setsA = 0,
    setsB = 0,
    servingTeam = null,
    flagA = null,
    flagB = null,
    logoA = null,
    logoB = null,
    // The web draws a notice banner above the board whenever the match has one
    // (Tiebreak / Match Point). Mobile has no notice pipeline yet, so it stays
    // hidden unless a caller passes one — the band is simply not drawn.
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

  // The web's fallback chain, preserved: row B and the points column reuse row
  // A's colour unless their own slot is set.
  const noticeBackground = c.c4;
  const noticeText = c.c11;
  const playerABackground = c.c1;
  const playerBBackground = c.c13 ?? c.c1;
  const accentBackground = c.c4;
  const playerAText = c.c2;
  const playerBText = c.c9 ?? c.c2;
  const setsBackground = c.c8 ?? c.c4;
  const setsText = c.c5;
  const gamesBackground = c.c3;
  const gamesText = c.c6;
  const pointsBackground = c.c10 ?? c.c1;
  const pointsText = c.c7;
  const indicatorColor = c.c12 ?? gamesBackground;

  const crestA = flagA || logoA;
  const crestB = flagB || logoB;
  const noticeVisible = showNotice && !!notice;

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          {/* Notice banner (y 0–27) */}
          {noticeVisible ? (
            <>
              <Path d="M0 0h146v27H0z" fill={noticeBackground} />
              <SvgText
                x={73}
                y={20.205}
                fill={noticeText}
                fontFamily={FONT}
                fontSize={NOTICE_FONT_SIZE}
                fontWeight={FONT_WEIGHT}
                textAnchor="middle">
                {notice}
              </SvgText>
            </>
          ) : null}

          {/* Right-hand columns: sets | games | points */}
          <Path d="M237 27h39v81h-39z" fill={setsBackground} />
          <Path d="M276 27h39v81h-39z" fill={gamesBackground} />
          <Path d="M315 27h39v81h-39z" fill={pointsBackground} />

          {/* Name-row backgrounds and the left accent rail */}
          <Rect x={11} y={27} width={226} height={42} fill={playerABackground} />
          <Rect x={11} y={69} width={226} height={39} fill={playerBBackground} />
          <Path d="M0 27h11v81H0z" fill={accentBackground} />

          <Crest mark={crestA} x={14} y={33} size={30} />
          <Crest mark={crestB} x={14} y={73} size={30} />

          {/* Names */}
          <SvgText
            x={50}
            y={ROW_A_Y}
            fill={playerAText}
            fontFamily={FONT}
            fontSize={FONT_SIZE}
            fontWeight={FONT_WEIGHT}>
            {teamA}
          </SvgText>
          <SvgText
            x={50}
            y={ROW_B_Y}
            fill={playerBText}
            fontFamily={FONT}
            fontSize={FONT_SIZE}
            fontWeight={FONT_WEIGHT}>
            {teamB}
          </SvgText>

          {/* Sets */}
          <SvgText
            x={249}
            y={ROW_A_Y}
            fill={setsText}
            fontFamily={FONT}
            fontSize={FONT_SIZE}
            fontWeight={FONT_WEIGHT}>
            {String(setsA)}
          </SvgText>
          <SvgText
            x={249}
            y={ROW_B_Y}
            fill={setsText}
            fontFamily={FONT}
            fontSize={FONT_SIZE}
            fontWeight={FONT_WEIGHT}>
            {String(setsB)}
          </SvgText>

          {/* Games */}
          <SvgText
            x={286.915}
            y={ROW_A_Y}
            fill={gamesText}
            fontFamily={FONT}
            fontSize={FONT_SIZE}
            fontWeight={FONT_WEIGHT}>
            {String(gamesA)}
          </SvgText>
          <SvgText
            x={286.915}
            y={ROW_B_Y}
            fill={gamesText}
            fontFamily={FONT}
            fontSize={FONT_SIZE}
            fontWeight={FONT_WEIGHT}>
            {String(gamesB)}
          </SvgText>

          {/* Points — centred in their column, unlike sets/games */}
          <SvgText
            x={334}
            y={ROW_A_Y}
            fill={pointsText}
            fontFamily={FONT}
            fontSize={FONT_SIZE}
            fontWeight={FONT_WEIGHT}
            textAnchor="middle">
            {toWebPointLabel(pointsA)}
          </SvgText>
          <SvgText
            x={334}
            y={ROW_B_Y}
            fill={pointsText}
            fontFamily={FONT}
            fontSize={FONT_SIZE}
            fontWeight={FONT_WEIGHT}
            textAnchor="middle">
            {toWebPointLabel(pointsB)}
          </SvgText>

          {/* Serve indicator — row A or row B */}
          {servingTeam ? (
            <Circle cx={220} cy={servingTeam === 'A' ? 49 : 90} r={4} fill={indicatorColor} />
          ) : null}

          {/* Hairline between the two name rows */}
          <Path
            d="M11 69h400"
            stroke="#9e9e9e"
            strokeWidth={0.25}
            strokeMiterlimit={10}
            opacity={0.61}
            fill="none"
          />
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default TennisBlueScoreboard;
