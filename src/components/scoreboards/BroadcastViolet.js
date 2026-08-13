import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import Svg, {Rect, Polygon, Text as SvgText, TSpan} from 'react-native-svg';
import FlagMark from './FlagMark';
import {boardCells} from './boardModel';
import {BROADCAST_BODY} from '../overlays/overlayFonts';
import {AnimatedEntrance, Pulse} from '../overlays/anim';

/**
 * BroadcastViolet — a live rebuild of the supplied purple "Broadcast" SVG. The
 * original had its names and scores outlined to vector paths (not editable), so
 * this keeps the exact chrome — purple panels (#33186B), two lighter score
 * cells (#7360DF), a left-arrow serve mark (#C499F3) and a separated final cell
 * with a white divider — but draws the names/scores with live text.
 *
 * Columns come from the board model (scoring/index.js#toBoard): two completed
 * game cells + the highlighted current cell. Works for any sport.
 *
 * Flags render in the left slot (emoji today). A planned feature will let users
 * supply their own flag images; the slot geometry is kept fixed so that swap is
 * a localized change. (See memory: project-user-flags.)
 */
const VIEWBOX_W = 591;
const VIEWBOX_H = 136;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
const FONT = BROADCAST_BODY;

// Colour slots exposed to the overlay inspector (see BroadcastDark for the
// rationale behind role-named keys).
const DEFAULT_COLORS = {
  board: '#33186B',
  cell: '#7360DF',
  arrow: '#C499F3',
  edge: '#ffffff',
  name: '#ffffff',
  setText: '#ffffff',
};

const COLOR_LABELS = {
  board: 'Board Background',
  cell: 'Sets Cell',
  arrow: 'Serve Arrow',
  edge: 'Board Edge',
  name: 'Text Team Name',
  setText: 'Sets Text',
};

const COLOR_GROUPS = {
  Board: ['board', 'edge'],
  Text: ['name'],
  Serve: ['arrow'],
  Sets: ['cell', 'setText'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const CELL1_X = 367;
const CELL2_X = 451;
const CELL_W = 80;
const CELL1_CX = CELL1_X + CELL_W / 2; // 407
const CELL2_CX = CELL2_X + CELL_W / 2; // 491
const FINAL_CX = 561;
const NAME_X = 100;

function fitName(name, cap = 16) {
  if (!name) return '';
  return name.length > cap ? name.slice(0, cap - 1) + '…' : name;
}

const BroadcastViolet = forwardRef(function BroadcastViolet(
  {
    teamA = 'PLAYER A',
    teamB = 'PLAYER B',
    sets = [{a: 0, b: 0, current: true}],
    servingTeam = null,
    flagA = null,
    flagB = null,
    seedA = null,
    seedB = null,
    teamAColor = null,
    teamBColor = null,
    logoA = null,
    logoB = null,
    pointsA = '',
    pointsB = '',
    showPoints = false,
    colors = null,
    width = 480,
    animated = true,
  },
  ref,
) {
  const c = colors ? {...DEFAULT_COLORS, ...colors} : DEFAULT_COLORS;
  const height = width / ASPECT;

  // Which sport this is decides what the three cells mean — see boardModel.
  const {cells: completed, finalA, finalB} = boardCells({
    columns: sets,
    pointsA,
    pointsB,
    showPoints,
  });
  const finalFor = side => (side === 'a' ? finalA : finalB);

  const val = (col, side) =>
    col && col[side] != null && col[side] !== '' ? String(col[side]) : '';

  // Per-row geometry: i=0 top (y 0..66), i=1 bottom (y 70..136).
  const rowTop = i => i * 70;
  const center = i => rowTop(i) + 33;
  const scoreY = i => center(i) + 12;
  const nameY = i => center(i) + 10;

  const renderRow = (name, seed, flag, i, serving) => {
    const top = rowTop(i);
    const side = i === 0 ? 'a' : 'b';
    return (
      <React.Fragment key={i}>
        {/* Board panel + score cells */}
        <Rect x="0" y={top} width={VIEWBOX_W} height="66" fill={c.board} />
        <Rect x={CELL1_X} y={top} width={CELL_W} height="66" fill={c.cell} />
        <Rect x={CELL2_X} y={top} width={CELL_W} height="66" fill={c.cell} />
        {/* White divider before the final cell */}
        <Rect x="528" y={top} width="5" height="66" fill={c.edge} />

        {(i === 0 ? teamAColor : teamBColor) ? (
          <Rect x="0" y={top} width="7" height="66" fill={i === 0 ? teamAColor : teamBColor} />
        ) : null}
        {(flag || (i === 0 ? logoA : logoB)) ? (
          <FlagMark
            flag={flag || (i === 0 ? logoA : logoB)}
            square={!flag}
            x={18}
            y={center(i) + 12}
            fontSize={36}
          />
        ) : null}
        <SvgText x={flag || (i === 0 ? logoA : logoB) ? NAME_X : 24} y={nameY(i)} fill={c.name} fontFamily={FONT} fontWeight="800" fontSize="30">
          {fitName(name)}
          {/* TSpan, not a nested SvgText: a nested <Text> starts its own run at
              the element's own x/y, so the seed rendered detached in the SVG's
              top-left corner (clipped by the viewBox) instead of following the
              name. TSpan is the inline run and inherits the current position. */}
          {seed ? <TSpan fill={c.arrow} fontWeight="700" fontSize="26">{`  (${seed})`}</TSpan> : null}
        </SvgText>

        {serving ? (
          <Polygon points={`357,${top + 45} 339,${top + 32.91} 357,${top + 21}`} fill={c.arrow} />
        ) : null}

        <SvgText x={CELL1_CX} y={scoreY(i)} fill={c.setText} fontFamily={FONT} fontWeight="800" fontSize="32" textAnchor="middle">{val(completed[0], side)}</SvgText>
        <SvgText x={CELL2_CX} y={scoreY(i)} fill={c.setText} fontFamily={FONT} fontWeight="800" fontSize="32" textAnchor="middle">{val(completed[1], side)}</SvgText>
        <SvgText x={FINAL_CX} y={scoreY(i)} fill={c.setText} fontFamily={FONT} fontWeight="800" fontSize="32" textAnchor="middle">{finalFor(side)}</SvgText>
      </React.Fragment>
    );
  };

  return (
    <AnimatedEntrance enabled={animated} from="bottom" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          {renderRow(teamA, seedA, flagA, 0, servingTeam === 'A')}
          {renderRow(teamB, seedB, flagB, 1, servingTeam === 'B')}
        </Svg>

        {/* Pulse over the serving row's arrow. */}
        {animated && servingTeam ? (
          <Pulse
            enabled
            style={[
              styles.servePulse,
              {
                left: 333 * (width / VIEWBOX_W),
                top: (rowTop(servingTeam === 'A' ? 0 : 1) + 22) * (height / VIEWBOX_H),
                width: 26 * (width / VIEWBOX_W),
                height: 24 * (height / VIEWBOX_H),
                borderRadius: 6 * (width / VIEWBOX_W),
              },
            ]}
          />
        ) : null}
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  servePulse: {position: 'absolute', borderWidth: 2, borderColor: '#C499F3'},
});

export default BroadcastViolet;
