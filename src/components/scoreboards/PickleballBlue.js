import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Rect, Circle, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';

/**
 * PickleballBlue — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/pickleball-blue-svg.tsx).
 *
 * A light plate carrying two blue name rows, then one score cell per game. The
 * LAST cell is the live one and takes the accent colourway; finished games take
 * the primary.
 *
 * This replaces an earlier arrangement that rendered the same exported art
 * through WebTierBoard. That worked visually but could only expose the FIVE
 * distinct colours present in the art, whereas the web defines TWELVE semantic
 * roles — several of which share #ffffff. Recolouring "Player A Text" there
 * also moved "Player B Text" and "Score Box Background", because they were one
 * literal. Hand-drawing the board is what makes the roles independent, which is
 * the whole point of the colour slots.
 */
const VIEWBOX_W = 629.09;
const VIEWBOX_H = 98.96;
const ASPECT = VIEWBOX_W / VIEWBOX_H;

const FONT = resolveFontFamily('Roboto', 900);
const NOTICE_FONT = resolveFontFamily('Roboto-Medium');
const TEXT_SIZE = 25.95;
const NOTICE_SIZE = 15.95;

// Score cells march right from here, one per game.
const CELL_X0 = 330.6;
const CELL_STEP = 48.1;
const CELL_W = 43.96;
const CELL_H = 33.04;
const ROW_A_Y = 25.65;
const ROW_B_Y = 62.47;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#e6e7e7',
  c2: '#010101',
  c3: '#e6e7e7',
  c4: '#0162a2',
  c5: '#ffffff',
  c6: '#0162a2',
  c7: '#ffffff',
  c8: '#ffffff',
  c9: '#0062a2',
  c10: '#0062a2',
  c11: '#ffffff',
  c12: '#ffffff',
};

const COLOR_LABELS = {
  c1: 'Notice Background',
  c2: 'Notice Text',
  c3: 'Board Background',
  c4: 'Player A Background',
  c5: 'Player A Text',
  c6: 'Player B Background',
  c7: 'Player B Text',
  c8: 'Score Box Background',
  c9: 'Score Box Text',
  c10: 'Score Box Accent Background',
  c11: 'Score Box Accent Text',
  c12: 'Server Indicator',
};

const COLOR_GROUPS = {
  Notice: ['c1', 'c2'],
  Board: ['c3'],
  'Player A': ['c4', 'c5'],
  'Player B': ['c6', 'c7'],
  Score: ['c8', 'c9', 'c10', 'c11'],
  Server: ['c12'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const PickleballBlue = forwardRef(function PickleballBlue(
  {
    teamA = 'Player A',
    teamB = 'Player B',
    sets = [],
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

  // The web's fallback chain: row B reuses row A's colours unless set.
  const teamBBackground = c.c6 ?? c.c4;
  const teamBText = c.c7 ?? c.c5;

  const cells = sets && sets.length ? sets : [{a: 0, b: 0, current: true}];
  const noticeVisible = showNotice && !!notice;

  // The plate that sits under the score cells grows with them.
  const plateLen = 53 + (cells.length - 1) * CELL_STEP;

  const cellText = (x, y, fill, value) => (
    <SvgText x={x} y={y} fill={fill} fontFamily={FONT} fontSize={TEXT_SIZE} textAnchor="middle">
      {String(value ?? '')}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          {noticeVisible ? (
            <>
              <Rect width={146.97} height={29.29} rx={2.06} ry={2.06} fill={c.c1} />
              <SvgText x={32.88} y={18.9} fill={c.c2} fontFamily={NOTICE_FONT} fontSize={NOTICE_SIZE}>
                {notice}
              </SvgText>
            </>
          ) : null}

          {/* Plate under the score cells, then the main board plate */}
          <Path
            d={`M322.49 22.08h${plateLen}c1.36 0 2.46 1.77 2.46 3.94v70.92c0 1.12-.57 2.03-1.26 2.03H200c-1.36 0-2.46-1.77-2.46-3.94v-69c0-2.18 1.1-3.94 2.46-3.94Z`}
            fill={c.c3}
          />
          <Path
            d="M2.27 22.08h326.05c1.26 0 2.27 1.77 2.27 3.94v70.92c0 1.12-.52 2.03-1.17 2.03H2.27C1.01 98.97 0 97.2 0 95.03v-69c0-2.18 1.02-3.94 2.27-3.94Z"
            fill={c.c3}
          />

          {/* Name rows */}
          <Rect x={5.36} y={ROW_A_Y} width={321.26} height={CELL_H} rx={1.28} ry={1.28} fill={c.c4} />
          <Rect x={5.36} y={ROW_B_Y} width={321.26} height={CELL_H} rx={1.29} ry={1.29} fill={teamBBackground} />

          <Crest mark={flagA || logoA} x={10} y={29.5} size={25} />
          <Crest mark={flagB || logoB} x={10} y={66.49} size={25} />

          <SvgText x={40} y={51.85} fill={c.c5} fontFamily={FONT} fontSize={TEXT_SIZE}>
            {teamA}
          </SvgText>
          <SvgText x={40} y={89.36} fill={teamBText} fontFamily={FONT} fontSize={TEXT_SIZE}>
            {teamB}
          </SvgText>

          {/* Serve dot */}
          {servingTeam ? (
            <Circle cx={314.78} cy={servingTeam === 'A' ? 42.17 : 79.28} r={3.27} fill={c.c12} />
          ) : null}

          {/* One cell per game — the live one takes the accent colourway */}
          {cells.map((col, i) => {
            const x = CELL_X0 + CELL_STEP * i;
            const cx = 352 + CELL_STEP * i;
            const live = i === cells.length - 1;
            const bg = live ? c.c10 : c.c8;
            const fg = live ? c.c11 : c.c9;
            return (
              <React.Fragment key={i}>
                <Rect x={x} y={ROW_A_Y} width={CELL_W} height={CELL_H} rx={1.28} ry={1.28} fill={bg} />
                <Rect x={x} y={ROW_B_Y} width={CELL_W} height={CELL_H} rx={1.28} ry={1.28} fill={bg} />
                {cellText(cx, 51.85, fg, col.a)}
                {cellText(cx, 89.36, fg, col.b)}
              </React.Fragment>
            );
          })}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default PickleballBlue;
