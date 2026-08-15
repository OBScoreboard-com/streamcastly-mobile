import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Rect, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';
import {reserveCells} from './boardModel';

/**
 * PickleballRed — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/pickleball-red-svg.tsx).
 *
 * Near-black board with a red accent bar, a triangular serve marker and a set
 * box per game to the right. See PickleballBlue for why these three are
 * hand-drawn rather than rendered from the exported art.
 */
// Height only — see the note on `rightSlots` for why the width is per-render.
const VIEWBOX_H = 91.44;

const FONT = resolveFontFamily('Roboto-Bold');
const NAME_SIZE = 19.23;
const NOTICE_SIZE = 18.15;

const BOX_X0 = 387.45;
const BOX_STEP = 40.9;
const BOX_W = 41.1;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#231f20',
  c2: '#ffffff',
  c4: '#ffffff',
  c5: '#ffffff',
  c6: '#ed1c24',
  c7: '#dc1e31',
  c8: '#231f20',
  c9: '#ffffff',
  c10: '#231f20',
  c12: '#231f20',
  c13: '#231f20',
};

const COLOR_LABELS = {
  c1: 'Notice Background',
  c2: 'Notice Text',
  c4: 'Player A Text',
  c5: 'Player B Text',
  c6: 'Background',
  c7: 'Server Indicator',
  c8: 'Set Box Background',
  c9: 'Set Box Text',
  c10: 'Score Text',
  c12: 'Player A Background',
  c13: 'Player B Background',
};

const COLOR_GROUPS = {
  Notice: ['c1', 'c2'],
  'Player A': ['c4', 'c12'],
  'Player B': ['c5', 'c13'],
  Score: ['c8', 'c9', 'c10', 'c6'],
  Accent: ['c7'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const PickleballRed = forwardRef(function PickleballRed(
  {
    teamA = 'Player A',
    teamB = 'Player B',
    sets = [],
    // Sport-shaped score boxes; see scoring/index.js#scoreCells.
    cells: boxes = [],
    boxModel = 'perGame',
    bestOf = 3,
    matchOver = false,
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
  const c = mergeColors(DEFAULT_COLORS, colors);

  // The web's fallback chain — these default to the board's own near-black.
  const boardBackground = '#231f20';
  const playerABackground = c.c12 ?? boardBackground;
  const playerBBackground = c.c13 ?? boardBackground;
  const setBoxBackground = c.c8 ?? boardBackground;
  const scoreText = c.c10 ?? boardBackground;

  // Sport-shaped box list; `sets` is the fallback for callers predating it.
  const cells = boxes && boxes.length ? boxes : sets && sets.length ? sets : [{a: 0, b: 0}];
  // This board splits its boxes in two: one number sits in the red block, the
  // rest in the white boxes to its right. WHICH number goes in the red block
  // depends on the box model, exactly as the web branches on tennisVariant:
  //   padel / pickleball — the red block holds the LIVE score (last box) and
  //     the white boxes hold the history, most recent FIRST (the web indexes
  //     them `tennisCurrentScore[len - number - 1]`, i.e. reversed);
  //   table tennis — the red block holds GAMES WON (first box) and the single
  //     white box holds the live points.
  // Mobile put the live score in the red block for every sport and ran the
  // history forwards, so a padel board showed its sets in the wrong order and a
  // table-tennis board showed points where the web shows games.
  const twoBox = boxModel === 'wonAndLive';
  const primary = twoBox ? cells[0] : cells[cells.length - 1];
  const boxesRight = twoBox ? cells.slice(1) : cells.slice(0, -1).reverse();
  // Scale from the MATCH, canvas from what is drawn — see the long note in
  // PickleballBlue. The reserve is one box SHORT of the others', because this
  // board's first box lives inside the red block rather than in the row to the
  // right of it; with no box in that row the art simply ends at the block.
  const rightSlots = Math.max(
    1,
    boxesRight.length,
    reserveCells(boxModel, bestOf, matchOver) - 1,
  );
  const boxesEnd = n => (n > 0 ? BOX_X0 + BOX_STEP * (n - 1) + BOX_W : BOX_X0);
  const unit = width / boxesEnd(rightSlots);
  const vbWidth = boxesEnd(boxesRight.length);
  const boardW = vbWidth * unit;
  const height = VIEWBOX_H * unit;
  const noticeVisible = showNotice && !!notice;

  const text = (x, y, fill, value, size = NAME_SIZE, anchor) => (
    <SvgText x={x} y={y} fill={fill} fontFamily={FONT} fontSize={size} textAnchor={anchor}>
      {String(value ?? '')}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width: boardW, height}}>
      <View ref={ref} style={{width: boardW, height}} collapsable={false}>
        <Svg width={boardW} height={height} viewBox={`0 0 ${vbWidth} ${VIEWBOX_H}`}>
          {noticeVisible ? (
            <>
              <Path d="M0 1h189.08v22.78H0z" fill={c.c1} />
              {text(93, 19.53, c.c2, notice, NOTICE_SIZE, 'middle')}
            </>
          ) : null}

          {/* Board plate, name rows, red accent block */}
          <Path d="M0 22.63h346.35v68.8H0z" fill={boardBackground} />
          <Rect x={0} y={22.63} width={346.35} height={34.4} fill={playerABackground} />
          <Rect x={0} y={57.03} width={346.35} height={34.4} fill={playerBBackground} />
          <Path d="M0 57.04h287.5" stroke={c.c6} strokeWidth={0.5} fill="none" />
          <Path d="M346.35 22.63h41.1v68.8h-41.1z" fill={c.c6} />

          <Crest mark={flagA || logoA} x={3} y={27} size={28} />
          <Crest mark={flagB || logoB} x={3} y={61} size={28} />

          {text(54, 46.41, c.c4, teamA)}
          {text(54, 81, c.c5, teamB)}

          {/* Serve triangle */}
          {servingTeam ? (
            <Path
              d={
                servingTeam === 'A'
                  ? 'm332.62 47.31-7.4-7.4 7.4-7.41v14.81z'
                  : 'm332.62 81.57-7.4-7.4 7.4-7.41v14.81z'
              }
              fill={c.c7}
            />
          ) : null}

          {/* The red block */}
          {text(366, 47.31, scoreText, primary?.a, NAME_SIZE, 'middle')}
          {text(366, 81.18, scoreText, primary?.b, NAME_SIZE, 'middle')}

          {/* White boxes to its right */}
          {boxesRight.map((col, i) => (
            <React.Fragment key={i}>
              <Rect x={BOX_X0 + BOX_STEP * i} y={22.63} width={BOX_W} height={68.8} fill={setBoxBackground} />
              {text(407.14 + BOX_STEP * i, 47.31, c.c9, col.a, NAME_SIZE, 'middle')}
              {text(407.14 + BOX_STEP * i, 81.76, c.c9, col.b, NAME_SIZE, 'middle')}
            </React.Fragment>
          ))}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default PickleballRed;
