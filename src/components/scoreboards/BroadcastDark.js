import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import Svg, {
  Path,
  Rect,
  Circle,
  Text as SvgText,
  TSpan,
  Defs,
  LinearGradient,
  Stop,
} from 'react-native-svg';
import FlagMark from './FlagMark';
import {boardCells} from './boardModel';
import {BROADCAST_BODY} from '../overlays/overlayFonts';
import {AnimatedEntrance, Pulse} from '../overlays/anim';

/**
 * BroadcastDark — a live rebuild of the supplied "Broadcast Pro" SVG. The
 * original had its names and scores outlined to vector paths (not editable), so
 * this keeps the exact chrome — rounded black panels, vertical-gradient score
 * cells (gradient flips per row), a white stadium "final" cell, the centre
 * divider and a donut serve mark — but draws the names/scores with live text.
 *
 * Columns come from the board model (scoring/index.js#toBoard): two completed
 * game cells + the highlighted current cell. Works for any sport.
 */
const VIEWBOX_W = 607;
const VIEWBOX_H = 150;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
const FONT = BROADCAST_BODY;

// Colour slots exposed to the overlay inspector. Named for their role (rather
// than the generic c1/c2 the auto-derived web arts get) because this art is
// hand-authored, so the editor can label them meaningfully.
const DEFAULT_COLORS = {
  bg: '#1B1B1B',
  cellTop: '#414141',
  cellBottom: '#000000',
  divider: '#000000',
  name: '#ffffff',
  seed: '#bdbdbd',
  serve: '#ffffff',
  setText: '#ffffff',
  finalFill: '#ffffff',
  finalStroke: '#000000',
  finalText: '#000000',
};

const COLOR_LABELS = {
  bg: 'Board Background',
  cellTop: 'Sets Cell Top',
  cellBottom: 'Sets Cell Bottom',
  divider: 'Board Divider',
  name: 'Text Team Name',
  seed: 'Text Seed',
  serve: 'Serve Mark',
  setText: 'Sets Text',
  finalFill: 'Current Cell',
  finalStroke: 'Current Cell Border',
  finalText: 'Current Cell Text',
};

const COLOR_GROUPS = {
  Board: ['bg', 'divider'],
  Text: ['name', 'seed'],
  Serve: ['serve'],
  Sets: ['cellTop', 'cellBottom', 'setText'],
  Current: ['finalFill', 'finalStroke', 'finalText'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

// Cell x-centres and row baselines pulled from the source art.
const CELL1_CX = 420.5;
const CELL2_CX = 498.5;
const FINAL_CX = 570;
const SERVE_CX = 359;
const NAME_X = 110;

function fitName(name, cap = 16) {
  if (!name) return '';
  return name.length > cap ? name.slice(0, cap - 1) + '…' : name;
}

const BroadcastDark = forwardRef(function BroadcastDark(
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
  const height = width / ASPECT;
  const c = colors ? {...DEFAULT_COLORS, ...colors} : DEFAULT_COLORS;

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

  // Per-row geometry: i=0 top (y 9..75), i=1 bottom (y 75..141).
  const scoreY = i => (i === 0 ? 53 : 119);
  const nameY = i => (i === 0 ? 52 : 118);
  const serveCY = i => (i === 0 ? 42 : 108);

  const cellGrad = i => (i === 0 ? 'url(#bd-top)' : 'url(#bd-bot)');

  const renderScores = i => {
    const side = i === 0 ? 'a' : 'b';
    const y = scoreY(i);
    return (
      <React.Fragment>
        <SvgText x={CELL1_CX} y={y} fill={c.setText} fontFamily={FONT} fontWeight="800" fontSize="34" textAnchor="middle">{val(completed[0], side)}</SvgText>
        <SvgText x={CELL2_CX} y={y} fill={c.setText} fontFamily={FONT} fontWeight="800" fontSize="34" textAnchor="middle">{val(completed[1], side)}</SvgText>
        <SvgText x={FINAL_CX} y={y} fill={c.finalText} fontFamily={FONT} fontWeight="800" fontSize="34" textAnchor="middle">{finalFor(side)}</SvgText>
      </React.Fragment>
    );
  };

  // Team crest fills the flag slot when no flag is set — same geometry either way.
  const renderRow = (name, seed, flag, i, serving, color, logo) => {
    const mark = flag || logo;
    return (
    <React.Fragment key={i}>
      {color ? (
        <Rect x="13" y={i === 0 ? 15 : 80} width="6" height="55" rx="2" fill={color} />
      ) : null}
      {mark ? (
        <FlagMark flag={mark} square={!flag} x={color ? 26 : 24} y={nameY(i)} fontSize={34} />
      ) : null}
      <SvgText x={mark ? NAME_X : color ? 30 : 30} y={nameY(i)} fill={c.name} fontFamily={FONT} fontWeight="800" fontSize="30">
        {fitName(name)}
        {seed ? <TSpan fill={c.seed} fontWeight="700" fontSize="26">{`  (${seed})`}</TSpan> : null}
      </SvgText>
      {serving ? (
        <React.Fragment>
          <Circle cx={SERVE_CX} cy={serveCY(i)} r="6" fill={c.serve} />
          <Circle cx={SERVE_CX} cy={serveCY(i)} r="2" fill={c.bg} />
        </React.Fragment>
      ) : null}
      {renderScores(i)}
    </React.Fragment>
    );
  };

  return (
    <AnimatedEntrance enabled={animated} from="bottom" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          <Defs>
            <LinearGradient id="bd-top" x1="0" y1="14" x2="0" y2="69" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={c.cellTop} />
              <Stop offset="1" stopColor={c.cellBottom} />
            </LinearGradient>
            <LinearGradient id="bd-bot" x1="0" y1="80" x2="0" y2="135" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={c.cellBottom} />
              <Stop offset="1" stopColor={c.cellTop} />
            </LinearGradient>
          </Defs>

          {/* Rounded black panels (top: round top-left, bottom: round bottom-left). */}
          <Path fill={c.bg} d="M9 34C9 20.193 20.193 9 34 9h506v66H9V34Z" />
          <Path fill={c.bg} d="M9 75h531v66H34c-13.807 0-25-11.193-25-25V75Z" />

          {/* Score cells (two per row), vertical gradient flipped per row. */}
          <Path fill={cellGrad(0)} d="M384 14h73v55h-73z" />
          <Path fill={cellGrad(0)} d="M462 14h73v55h-73z" />
          <Path fill={cellGrad(1)} d="M384 80h73v55h-73z" />
          <Path fill={cellGrad(1)} d="M462 80h73v55h-73z" />

          {/* Centre divider. */}
          <Path stroke={c.divider} strokeWidth="3" d="M540 74.5H8.999" />

          {/* Stadium "final" cells (white, rounded outer corners). */}
          <Path fill={c.finalFill} stroke={c.finalStroke} strokeWidth="4" d="M575 11c12.703 0 23 10.297 23 23v39h-56V11h33Z" />
          <Path fill={c.finalFill} stroke={c.finalStroke} strokeWidth="4" d="M598 77v39c0 12.703-10.297 23-23 23h-33V77h56Z" />

          {renderRow(teamA, seedA, flagA, 0, servingTeam === 'A', teamAColor, logoA)}
          {renderRow(teamB, seedB, flagB, 1, servingTeam === 'B', teamBColor, logoB)}
        </Svg>

        {/* Pulse over the serving row's donut. */}
        {animated && servingTeam ? (
          <Pulse
            enabled
            style={[
              styles.servePulse,
              {
                left: (SERVE_CX - 10) * (width / VIEWBOX_W),
                top: (serveCY(servingTeam === 'A' ? 0 : 1) - 10) * (height / VIEWBOX_H),
                width: 20 * (width / VIEWBOX_W),
                height: 20 * (height / VIEWBOX_H),
                borderRadius: 10 * (width / VIEWBOX_W),
              },
            ]}
          />
        ) : null}
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  servePulse: {position: 'absolute', borderWidth: 2, borderColor: '#ffffff'},
});

export default BroadcastDark;
