import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Rect, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';

/**
 * BadmintonScoreboard4 — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/badminton-scoreboard-4.tsx).
 *
 * Light board: grey outer plate, white name rows behind a green accent bar,
 * green score boxes, and a right panel for the live rally. See
 * BadmintonScoreboard1 for the width-reservation and animation notes.
 */
const VIEWBOX_H = 134;
const COL_X0 = 400;
const COL_W = 67;
const BOX_W = 64;
const RIGHT_BASE_X = 397;
const RIGHT_W = 75;

const FONT = resolveFontFamily('Unbounded', 600);
const NAME_SIZE = 25;
const DIGIT_SIZE = 30;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#e5e5e5',
  c2: '#ffffff',
  c3: '#005e00',
  c4: '#0b1f41',
  c5: '#ffffff',
  c6: '#005e00',
  c7: '#005e00',
};

const COLOR_LABELS = {
  c1: 'Outer Background',
  c2: 'Row Background',
  c3: 'Score Box Background',
  c4: 'Name Text',
  c5: 'Score Text',
  c6: 'Right Panel Text',
  c7: 'Accent Bar',
};

const COLOR_GROUPS = {
  Background: ['c1', 'c2'],
  Scores: ['c3', 'c5'],
  Text: ['c4', 'c6'],
  Accent: ['c7'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const BadmintonScoreboard4 = forwardRef(function BadmintonScoreboard4(
  {
    teamA = 'Player A',
    teamB = 'Player B',
    pointsA = 0,
    pointsB = 0,
    sets = [],
    bestOf = 3,
    servingTeam = null,
    flagA = null,
    flagB = null,
    logoA = null,
    logoB = null,
    matchOver = false,
    colors = null,
    width = 480,
    animated = true,
  },
  ref,
) {
  const c = mergeColors(DEFAULT_COLORS, colors);

  // `sets` is the sport-neutral column model: finished games first, the live one
  // last — EXCEPT once the match is decided, when there is no live column (the
  // deciding game is already the final entry, so scoring/index.js#toBoard stops
  // appending one). Slicing unconditionally ate the deciding game's column.
  const history = matchOver ? sets || [] : (sets || []).slice(0, -1);
  // Columns are reserved for the whole match up front, so the board never
  // re-fits itself as games complete. A best-of-N that runs the distance needs
  // one more column than that reserve: the web draws `gameNumber + 1` columns
  // at match end and lets the last overflow its viewBox, which react-native-svg
  // would CLIP, so the reserve grows here instead of the column being dropped.
  const maxHist = Math.max(0, bestOf - 1);
  const colCount = Math.max(maxHist, history.length);
  const visibleCount = history.length;
  const rightShift = visibleCount * COL_W;
  const rightX = RIGHT_BASE_X + rightShift;

  const vbWidth = RIGHT_BASE_X + colCount * COL_W + (matchOver ? 0 : RIGHT_W);
  const height = (width * VIEWBOX_H) / vbWidth;

  const digit = (x, y, fill, value) => (
    <SvgText x={x} y={y} fill={fill} fontFamily={FONT} fontSize={DIGIT_SIZE} textAnchor="middle">
      {String(value)}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${vbWidth} ${VIEWBOX_H}`}>
          {/* Outer plate, then the two white rows on top of it */}
          <Rect x={0} y={0} width={vbWidth} height={VIEWBOX_H} fill={c.c1} />
          <Path d={`M0 0h${RIGHT_BASE_X + rightShift}v66H0z`} fill={c.c2} />
          <Path d={`M0 68h${RIGHT_BASE_X + rightShift}v66H0z`} fill={c.c2} />

          {/* Accent bar down the left edge of each row */}
          <Rect x={0} y={0} width={8} height={66} fill={c.c7} />
          <Rect x={0} y={68} width={8} height={66} fill={c.c7} />

          <Crest mark={flagA || logoA} x={10} y={8} size={50} />
          <Crest mark={flagB || logoB} x={10} y={76} size={50} />

          <SvgText x={99.147} y={42.375} fill={c.c4} fontFamily={FONT} fontSize={NAME_SIZE}>
            {teamA}
          </SvgText>
          <SvgText x={99.2} y={110.375} fill={c.c4} fontFamily={FONT} fontSize={NAME_SIZE}>
            {teamB}
          </SvgText>

          {/* One box per completed game */}
          {history.map((col, i) => {
            const x = COL_X0 + i * COL_W;
            const cx = x + BOX_W / 2;
            return (
              <React.Fragment key={i}>
                <Path d={`M${x} 0h${BOX_W}v66h-${BOX_W}z`} fill={c.c3} />
                <Path d={`M${x} 68h${BOX_W}v66h-${BOX_W}z`} fill={c.c3} />
                {digit(cx, 42.375, c.c5, col.a)}
                {digit(cx, 110.375, c.c5, col.b)}
              </React.Fragment>
            );
          })}

          {/* Right panel — the live rally score, on the row background */}
          {matchOver ? null : (
            <>
              <Path d={`M${rightX} 0h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c2} />
              <Path d={`M${rightX} 68h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c2} />
              {digit(rightX + RIGHT_W / 2, 42.375, c.c6, pointsA)}
              {digit(rightX + RIGHT_W / 2, 110.375, c.c6, pointsB)}
            </>
          )}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default BadmintonScoreboard4;
