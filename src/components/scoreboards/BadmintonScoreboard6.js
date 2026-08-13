import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Rect, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';

/**
 * BadmintonScoreboard6 — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/badminton-scoreboard-6.tsx).
 *
 * A single rounded dark pill with a cream border: names on the left, a cream
 * rounded score pill per completed game, and a circular badge on the right for
 * the live rally. See BadmintonScoreboard1 for the width-reservation and
 * animation notes.
 *
 * Not ported: the two decorative "wave" sweeps across each row. They are drawn
 * from a fixed 665-unit path that the web rescales as the board grows, and they
 * read as a faint sheen — carrying them without the gradient stack they depend
 * on would look like an artefact rather than a highlight.
 */
const VIEWBOX_H = 139;
const COL_X0 = 492.5;
const COL_W = 85;
const BOX_W = 75;
const RIGHT_BASE_X = 497.5;
const RIGHT_W = 75;

const FONT = resolveFontFamily('Sora', 700);
const DIGIT_FONT = resolveFontFamily('Sora', 600);
const NAME_SIZE = 25;
const DIGIT_SIZE = 30;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#002527',
  c2: '#fff4b7',
  c3: '#fff4b7',
  c4: '#052d30',
  c5: '#093336',
  c6: '#ebd8a2',
  c7: '#fff4b7',
};

const COLOR_LABELS = {
  c1: 'Panel Background',
  c2: 'Score Pill Background',
  c3: 'Name Text',
  c4: 'Score Text',
  c5: 'Right Circle Background',
  c6: 'Right Circle Text',
  c7: 'Border',
};

const COLOR_GROUPS = {
  Panel: ['c1', 'c7'],
  Scores: ['c2', 'c4'],
  Text: ['c3'],
  'Right Panel': ['c5', 'c6'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const BadmintonScoreboard6 = forwardRef(function BadmintonScoreboard6(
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

  const vbWidth = (matchOver ? RIGHT_BASE_X : 575) + colCount * COL_W;
  const height = (width * VIEWBOX_H) / vbWidth;

  // The pill's straight run between its rounded corners.
  const pillW = vbWidth - 5;
  const pillHSegment = pillW - 60;
  const outerPillD = `M2.5 32.5c0-16.568 13.432-30 30-30h${pillHSegment}c16.569 0 30 13.432 30 30v74c0 16.569-13.431 30-30 30h-${pillHSegment}c-16.569 0-30-13.431-30-30z`;
  const outerBorderD = `M${vbWidth - 32.5} 1.25c17.259 0 31.25 13.991 31.25 31.25v74c0 17.259-13.991 31.25-31.25 31.25h-${pillHSegment + 2}c-17.259 0-31.25-13.991-31.25-31.25v-74c0-17.259 13.991-31.25 31.25-31.25z`;

  const digit = (x, y, fill, value) => (
    <SvgText x={x} y={y} fill={fill} fontFamily={DIGIT_FONT} fontSize={DIGIT_SIZE} textAnchor="middle">
      {String(value)}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${vbWidth} ${VIEWBOX_H}`}>
          {/* Rounded body and its cream border */}
          <Path d={outerPillD} fill={c.c1} />
          <Path d={outerBorderD} fill="none" stroke={c.c7} strokeWidth={2.5} />

          <Crest mark={flagA || logoA} x={10} y={8} size={50} />
          <Crest mark={flagB || logoB} x={10} y={77} size={50} />

          <SvgText x={111.975} y={44} fill={c.c3} fontFamily={FONT} fontSize={NAME_SIZE}>
            {teamA}
          </SvgText>
          <SvgText x={110.654} y={112} fill={c.c3} fontFamily={FONT} fontSize={NAME_SIZE}>
            {teamB}
          </SvgText>

          {/* One rounded pill per completed game */}
          {history.map((col, i) => {
            const x = COL_X0 + i * COL_W;
            const cx = x + BOX_W / 2;
            return (
              <React.Fragment key={i}>
                <Rect x={x} y={10.5} width={BOX_W} height={50} rx={25} fill={c.c2} />
                <Rect x={x} y={78.5} width={BOX_W} height={50} rx={25} fill={c.c2} />
                {digit(cx, 45.7, c.c4, col.a)}
                {digit(cx, 113.7, c.c4, col.b)}
              </React.Fragment>
            );
          })}

          {/* Right badge — the live rally score in a circle */}
          {matchOver ? null : (
            <>
              <Path d={`M${RIGHT_BASE_X + rightShift} 2.5h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c2} />
              <Path d={`M${RIGHT_BASE_X + rightShift} 70.5h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c2} />
              <Rect x={RIGHT_BASE_X + rightShift + 10} y={8.5} width={55} height={55} rx={27.5} fill={c.c5} />
              <Rect x={RIGHT_BASE_X + rightShift + 9} y={75.5} width={57} height={56} rx={28} fill={c.c5} />
              {digit(RIGHT_BASE_X + rightShift + 37.5, 46.2, c.c6, pointsA)}
              {digit(RIGHT_BASE_X + rightShift + 37.5, 113.7, c.c6, pointsB)}
            </>
          )}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default BadmintonScoreboard6;
