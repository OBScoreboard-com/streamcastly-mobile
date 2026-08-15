import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Rect, Ellipse, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';
import {reserveCells} from './boardModel';

/**
 * PickleballGreen — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/pickleball-green-svg.tsx).
 *
 * Deep teal board with two name rows and a column per game to the right; the
 * live column takes the active colourway. See PickleballBlue for why these
 * three are hand-drawn rather than rendered from the exported art.
 *
 * The art squeezes its text horizontally with `matrix(.96 0 0 1 …)`; that is
 * carried through as a scaleX so the names sit exactly where the web puts them.
 */
// Height only. The WIDTH is worked out per render from the boxes the match can
// reach (see `slots` below); the art's own width held room for more than any
// format this board is offered to can fill.
const VIEWBOX_H = 92.48;

const FONT = resolveFontFamily('Roboto-Medium');
const TEXT_SIZE = 25.54;
const NOTICE_SIZE = 15.33;

const COL_X0 = 275.37;
const COL_STEP = 37;
const COL_W = 37.31;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#117980',
  c2: '#ffffff',
  c3: '#044553',
  c4: '#ffffff',
  c5: '#ffffff',
  // NOTE the web disagrees with itself here: its registry sets c6 = #044553 and
  // c7 = #117980, while the component's inline fallbacks are the other way
  // round. The registry always wins at runtime (its defaultColor is what gets
  // passed in), so these are the registry's values — and the roles below keep
  // the component's wiring: c6 paints the LIVE game, c7 the finished ones.
  c6: '#044553',
  c7: '#117980',
  c8: '#ffffff',
  c10: '#e7ec9e',
  c11: '#044553',
  c12: '#044553',
};

const COLOR_LABELS = {
  c1: 'Notice Background',
  c2: 'Notice Text',
  c3: 'Board Background',
  c4: 'Player A Text',
  c5: 'Player B Text',
  c6: 'Legs/ Sets  ',
  c7: 'Current Game',
  c8: 'Text',
  c10: 'Server Indicator',
  c11: 'Player A Background',
  c12: 'Player B Background',
};

const COLOR_GROUPS = {
  Notice: ['c1', 'c2'],
  Board: ['c3'],
  'Player A': ['c4', 'c11'],
  'Player B': ['c5', 'c12'],
  Games: ['c6', 'c7', 'c8'],
  Server: ['c10'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const PickleballGreen = forwardRef(function PickleballGreen(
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

  // The web's fallback chain — these four default to the board colour.
  const playerABackground = c.c11 ?? c.c3;
  const playerBBackground = c.c12 ?? c.c3;
  const gameInactiveBackground = c.c7 ?? c.c3;

  // Sport-shaped box list; `sets` is the fallback for callers predating it.
  const cells = boxes && boxes.length ? boxes : sets && sets.length ? sets : [{a: 0, b: 0}];
  // Scale from the MATCH, canvas from what is drawn — see the long note in
  // PickleballBlue. The reserve (boardModel#reserveCells) holds the board's
  // scale steady as games finish; the view hugs the boxes that exist, so the
  // placement editor measures the art and not an empty tail.
  const slots = Math.max(cells.length, reserveCells(boxModel, bestOf, matchOver));
  const colsEnd = n => COL_X0 + COL_STEP * (n - 1) + COL_W;
  const unit = width / colsEnd(slots);
  const vbWidth = colsEnd(cells.length);
  const boardW = vbWidth * unit;
  const height = VIEWBOX_H * unit;
  const noticeVisible = showNotice && !!notice;

  // The art condenses its text to 96% width; matched here.
  const squeeze = 'scale(0.96 1)';
  const text = (x, y, fill, value, size = TEXT_SIZE, anchor) => (
    <SvgText
      x={x / 0.96}
      y={y}
      fill={fill}
      fontFamily={FONT}
      fontSize={size}
      textAnchor={anchor}
      transform={squeeze}>
      {String(value ?? '')}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width: boardW, height}}>
      <View ref={ref} style={{width: boardW, height}} collapsable={false}>
        <Svg width={boardW} height={height} viewBox={`0 0 ${vbWidth} ${VIEWBOX_H}`}>
          {noticeVisible ? (
            <>
              <Path d="M0 0h122.89v18.91H0z" fill={c.c1} />
              {text(61.5, 14.78, c.c2, notice, NOTICE_SIZE, 'middle')}
            </>
          ) : null}

          {/* Board plate and the two name rows */}
          <Path d="M0 18.91h275.37v73.57H0z" fill={c.c3} />
          <Rect x={0} y={18.91} width={275.37} height={36.78} fill={playerABackground} />
          <Rect x={0} y={55.69} width={275.37} height={36.79} fill={playerBBackground} />

          <Crest mark={flagA || logoA} x={210} y={25} size={28} />
          <Crest mark={flagB || logoB} x={210} y={59} size={28} />

          {text(5.6, 48.91, c.c4, teamA)}
          {text(5.87, 82, c.c5, teamB)}

          {/* Serve dot */}
          {servingTeam ? (
            <Ellipse cx={262.04} cy={servingTeam === 'A' ? 39.98 : 74} rx={3.17} ry={3.47} fill={c.c10} />
          ) : null}

          {/* One column per box. The web fills the FINISHED boxes with the
              active colour and leaves the live one inactive (`useActive =
              number < gameNumber`), plus a divider on the active ones only.
              Mobile had this inverted — it accented the live box — so a
              completed game and the one in progress swapped appearances. */}
          {cells.map((col, i) => {
            const done = i < cells.length - 1;
            return (
              <React.Fragment key={i}>
                <Path
                  d={`M${COL_X0 + i * COL_STEP} 18.91h${COL_W}v73.57h-${COL_W}z`}
                  fill={done ? c.c6 : gameInactiveBackground}
                />
                {text(293 + i * COL_STEP, 48.29, c.c8, col.a, TEXT_SIZE, 'middle')}
                {text(293 + i * COL_STEP, 82, c.c8, col.b, TEXT_SIZE, 'middle')}
                {done ? (
                  <Path
                    d={`M${312.37 + i * COL_STEP} 23.83V86.7`}
                    stroke={c.c3}
                    strokeWidth={0.5}
                    fill="none"
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default PickleballGreen;
