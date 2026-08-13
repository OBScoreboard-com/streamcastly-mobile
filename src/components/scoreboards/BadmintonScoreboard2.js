import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';

/**
 * BadmintonScoreboard2 — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/badminton-scoreboard-2.tsx).
 *
 * Violet two-row bar: name panel, one box per COMPLETED game, then a right-hand
 * panel carrying the live rally score. Width is reserved for the whole match so
 * the overlay never re-fits mid-game — see BadmintonScoreboard1 for the full
 * reasoning, and for what the framer-motion original does that this does not.
 */
const VIEWBOX_H = 136;
const COL_X0 = 367;
const COL_W = 84;
const BOX_W = 80;
const RIGHT_BASE_X = COL_X0 - 4;
const RIGHT_W = 60;

const FONT = resolveFontFamily('Sora', 600);
const NAME_SIZE = 25;
const DIGIT_SIZE = 30;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#33186b',
  c2: '#7360df',
  c3: '#ffffff',
  c4: '#ffffff',
  c5: '#ffffff',
  c6: '#c499f3',
};

const COLOR_LABELS = {
  c1: 'Panel Background',
  c2: 'Score Box Background',
  c3: 'Name Text',
  c4: 'Score Text',
  c5: 'Game Number Text',
  c6: 'Serve Indicator',
};

const COLOR_GROUPS = {
  Panel: ['c1', 'c2'],
  Text: ['c3', 'c4', 'c5'],
  Server: ['c6'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const BadmintonScoreboard2 = forwardRef(function BadmintonScoreboard2(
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
  const rightX = RIGHT_BASE_X + visibleCount * COL_W;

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
          {/* Two full-width rows */}
          <Path d={`M0 0h${vbWidth}v66H0z`} fill={c.c1} />
          <Path d={`M0 70h${vbWidth}v66H0z`} fill={c.c1} />

          <Crest mark={flagA || logoA} x={5} y={5} size={56} />
          <Crest mark={flagB || logoB} x={5} y={75} size={56} />

          {/* Names */}
          <SvgText x={99.348} y={41.75} fill={c.c3} fontFamily={FONT} fontSize={NAME_SIZE}>
            {teamA}
          </SvgText>
          <SvgText x={99.348} y={111.75} fill={c.c3} fontFamily={FONT} fontSize={NAME_SIZE}>
            {teamB}
          </SvgText>

          {/* One box per completed game */}
          {history.map((col, i) => {
            const x = COL_X0 + i * COL_W;
            const cx = x + BOX_W / 2;
            return (
              <React.Fragment key={i}>
                <Path d={`M${x} 0h${BOX_W}v66h-${BOX_W}z`} fill={c.c2} />
                <Path d={`M${x} 70h${BOX_W}v66h-${BOX_W}z`} fill={c.c2} />
                {digit(cx, 43.2, c.c4, col.a)}
                {digit(cx, 113.2, c.c4, col.b)}
              </React.Fragment>
            );
          })}

          {/* Serve triangle on the serving row */}
          {servingTeam ? (
            <Path
              d={servingTeam === 'A' ? 'm357 45-18-12.09L357 21z' : 'm357 115-18-12.09L357 91z'}
              fill={c.c6}
            />
          ) : null}

          {/* Right panel — the live rally score */}
          {matchOver ? null : (
            <>
              <Path d={`M${rightX} 0h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c1} />
              <Path d={`M${rightX} 70h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c1} />
              {/* The art's inner edge, a translucent black sliver */}
              <Path d={`M${rightX + RIGHT_W - 4} 66V0h5v66z`} fill="#000" fillOpacity={0.5} />
              <Path d={`M${rightX + RIGHT_W - 4} 136V70h5v66z`} fill="#000" fillOpacity={0.5} />
              {digit(rightX + RIGHT_W / 2, 43.2, c.c5, pointsA)}
              {digit(rightX + RIGHT_W / 2, 113.2, c.c5, pointsB)}
            </>
          )}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default BadmintonScoreboard2;
