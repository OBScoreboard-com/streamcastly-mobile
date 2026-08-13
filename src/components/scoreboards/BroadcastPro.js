import React, { forwardRef } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, {
  Rect,
  Path,
  Polygon,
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
import { AnimatedEntrance, Pulse } from '../overlays/anim';

/**
 * BroadcastPro — live rebuilds of three supplied premium scoreboard SVGs whose
 * names/scores were outlined to vector paths (not editable). Keeps each design's
 * chrome and draws names/scores with live text. One component, three themes:
 *   green   — green cells on a white board with a green accent stripe
 *   bronze  — bronze top / green bottom rows, gold rounded-square chips
 *   teal    — cream-bordered dark teal board, cream pills + circular total
 *
 * Per row: flag · NAME (seed) · serve mark · [game][game] · [current].
 * Columns come from the board model (scoring/index.js#toBoard); works for any
 * sport. Flags render in the left slot (emoji today — a planned feature will let
 * users supply flag images; see memory project-user-flags).
 */
const VIEWBOX_W = 612;
const VIEWBOX_H = 136;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
const FONT = BROADCAST_BODY;

const PAD = 6;
const ROW_GAP = 4;
const ROW_H = (VIEWBOX_H - ROW_GAP) / 2; // 66
const FINAL_W = 76;
const GAME_W = 64;
const GAP = 3;
const FINAL_X = VIEWBOX_W - PAD - FINAL_W; // 530
const GAME2_X = FINAL_X - GAP - GAME_W; // 463
const GAME1_X = GAME2_X - GAP - GAME_W; // 396
const SERVE_X = GAME1_X - 24; // 372
const NAME_X = 96;

const THEMES = {
  green: {
    outer: '#E5E5E5', rows: ['#ffffff', '#ffffff'], gradient: false,
    leftStripe: '#005E00', border: null, divider: '#E5E5E5',
    name: '#0B1F41', seed: '#46506a', serve: 'triangle', serveColor: '#0B1F41',
    cellShape: 'rect', cell: '#005E00', cellText: '#ffffff',
    finalShape: 'rect', finalFill: '#ffffff', finalText: '#005E00', finalStroke: '#d6d6d6',
  },
  bronze: {
    outer: '#1a0d04', rows: ['#7a3b16', '#0f4a2e'], gradient: false, rowSplit: true,
    leftStripe: null, border: null, divider: 'rgba(0,0,0,0.3)',
    name: '#ecca7e', seed: '#d8b46a', serve: 'triangle', serveColor: '#ecca7e',
    cellShape: 'round', cell: 'rgba(0,0,0,0.30)', cellStroke: '#c8a25a', cellText: '#ecca7e',
    finalShape: 'round', finalFill: 'rgba(0,0,0,0.34)', finalStroke: '#e6c573', finalText: '#f5e6b0',
    finalFrame: '#e6c573',
  },
  teal: {
    outer: '#0a2421', rows: ['#04282b', '#093336'], gradient: true,
    leftStripe: null, border: { color: '#FFF4B7', width: 4, rx: 18 }, divider: '#FFF4B7',
    name: '#FFF4B7', seed: '#cfd29a', serve: 'shuttle', serveColor: '#ffffff',
    cellShape: 'pill', cell: '#FFF4B7', cellText: '#093336',
    finalShape: 'circle', finalFill: '#093336', finalText: '#EBD8A2',
  },
};

function fitName(name, cap = 16) {
  if (!name) return '';
  return name.length > cap ? name.slice(0, cap - 1) + '…' : name;
}

/**
 * Colour slots this board exposes to the overlay inspector. Keys are the theme's
 * own role names rather than the generic c1/c2 the web arts get, because these
 * roles are hand-authored and already have meaning — the editor can say
 * "Set cell text" instead of "Colour 9".
 *
 * `rows` is a two-element array in the theme, so it is flattened to row1/row2.
 */
const COLOR_SLOT_LABELS = {
  outer: 'Board Background',
  row1: 'Board Row 1',
  row2: 'Board Row 2',
  divider: 'Board Divider',
  leftStripe: 'Board Accent Stripe',
  name: 'Text Team Name',
  seed: 'Text Seed',
  serveColor: 'Serve Mark',
  cell: 'Sets Cell',
  cellText: 'Sets Cell Text',
  finalFill: 'Current Cell',
  finalText: 'Current Cell Text',
};

const COLOR_SLOT_GROUPS = {
  Board: ['outer', 'row1', 'row2', 'divider', 'leftStripe'],
  Text: ['name', 'seed'],
  Serve: ['serveColor'],
  Sets: ['cell', 'cellText'],
  Current: ['finalFill', 'finalText'],
};

/**
 * Build the catalog colour metadata for one of this board's themes. Slots the
 * theme leaves unset (bronze and teal have no accent stripe) are omitted, so
 * the inspector never offers a colour that paints nothing.
 */
export function colorSlotsFor(themeName) {
  const theme = THEMES[themeName] || THEMES.green;
  const flat = {...theme, row1: theme.rows?.[0], row2: theme.rows?.[1]};
  const defaultColor = {};
  for (const key of Object.keys(COLOR_SLOT_LABELS)) {
    if (typeof flat[key] === 'string') defaultColor[key] = flat[key];
  }
  const colorGroups = {};
  for (const [group, keys] of Object.entries(COLOR_SLOT_GROUPS)) {
    const present = keys.filter(k => defaultColor[k] !== undefined);
    if (present.length) colorGroups[group] = present;
  }
  return {defaultColor, colorLabels: COLOR_SLOT_LABELS, colorGroups};
}

/** Merge the instance's colour overrides onto a theme, restoring `rows`. */
function themeWithColors(theme, colors) {
  if (!colors) return theme;
  const next = {...theme, ...colors};
  next.rows = [
    colors.row1 ?? theme.rows?.[0],
    colors.row2 ?? theme.rows?.[1],
  ];
  return next;
}

const BroadcastPro = forwardRef(function BroadcastPro(
  {
    teamA = 'PLAYER A',
    teamB = 'PLAYER B',
    sets = [{ a: 0, b: 0, current: true }],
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
    theme = 'green',
    colors = null,
    width = 500,
    animated = true,
  },
  ref,
) {
  const height = width / ASPECT;
  const t = themeWithColors(THEMES[theme] || THEMES.green, colors);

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

  const rowTop = i => i * (ROW_H + ROW_GAP);
  const center = i => rowTop(i) + ROW_H / 2;
  const nameY = i => center(i) + 10;
  const cellY = i => rowTop(i) + 9;
  const cellH = ROW_H - 18;

  const serveMark = (i, color) => {
    const cx = SERVE_X;
    const cy = center(i);
    if (t.serve === 'triangle')
      return <Polygon points={`${cx + 8},${cy - 9} ${cx + 8},${cy + 9} ${cx - 9},${cy}`} fill={color} />;
    // shuttle
    return (
      <React.Fragment>
        <Path d={`M${cx - 9},${cy - 9} L${cx + 9},${cy - 9} L${cx + 5},${cy + 3} L${cx - 5},${cy + 3} Z`} fill={color} />
        <Circle cx={cx} cy={cy + 6} r="4.5" fill={color} />
      </React.Fragment>
    );
  };

  const drawCell = (x, w, shape, fill, stroke, text, value, i) => {
    const y = cellY(i);
    const sw = stroke ? 2 : 0;
    let box;
    if (shape === 'circle') {
      const r = cellH / 2;
      box = <Circle cx={x + w / 2} cy={y + r} r={r} fill={fill} stroke={stroke} strokeWidth={sw} />;
    } else {
      const rx = shape === 'pill' ? cellH / 2 : shape === 'round' ? 12 : 6;
      box = <Rect x={x} y={y} width={w} height={cellH} rx={rx} fill={fill} stroke={stroke} strokeWidth={sw} />;
    }
    return (
      <React.Fragment key={`${i}-${x}`}>
        {box}
        <SvgText x={x + w / 2} y={y + cellH / 2 + 12} fill={text} fontFamily={FONT} fontWeight="800" fontSize="34" textAnchor="middle">
          {value}
        </SvgText>
      </React.Fragment>
    );
  };

  const renderRow = (name, seed, flag, i, serving) => {
    const side = i === 0 ? 'a' : 'b';
    const teamColor = i === 0 ? teamAColor : teamBColor;
    const logo = i === 0 ? logoA : logoB;
    const mark = flag || logo;
    return (
      <React.Fragment key={i}>
        {teamColor ? (
          <Rect x="2" y={rowTop(i) + 4} width="6" height={ROW_H - 8} rx="2" fill={teamColor} />
        ) : null}
        {mark ? (
          <FlagMark
            flag={mark}
            square={!flag}
            x={t.leftStripe || teamColor ? 20 : 14}
            y={center(i) + 12}
            fontSize={34}
          />
        ) : null}
        <SvgText x={mark ? NAME_X : 24} y={nameY(i)} fill={t.name} fontFamily={FONT} fontWeight="800" fontSize="30">
          {fitName(name)}
          {seed ? <TSpan fill={t.seed} fontWeight="700" fontSize="26">{`  (${seed})`}</TSpan> : null}
        </SvgText>
        {serving ? serveMark(i, t.serveColor) : null}
        {drawCell(GAME1_X, GAME_W, t.cellShape, t.cell, t.cellStroke, t.cellText, val(completed[0], side), i)}
        {drawCell(GAME2_X, GAME_W, t.cellShape, t.cell, t.cellStroke, t.cellText, val(completed[1], side), i)}
        {drawCell(FINAL_X, FINAL_W, t.finalShape, t.finalFill, t.finalStroke, t.finalText, finalFor(side), i)}
      </React.Fragment>
    );
  };

  return (
    <AnimatedEntrance enabled={animated} from="bottom" style={{ width, height }}>
      <View ref={ref} style={{ width, height }} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          <Defs>
            <LinearGradient id={`bp-${theme}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.rows[0]} />
              <Stop offset="1" stopColor={t.rows[1]} />
            </LinearGradient>
          </Defs>

          {/* Board background */}
          {t.rowSplit ? (
            <>
              <Rect x="0" y={rowTop(0)} width={VIEWBOX_W} height={ROW_H} rx="10" fill={t.rows[0]} />
              <Rect x="0" y={rowTop(1)} width={VIEWBOX_W} height={ROW_H} rx="10" fill={t.rows[1]} />
            </>
          ) : (
            <Rect
              x="0" y="0" width={VIEWBOX_W} height={VIEWBOX_H}
              rx={t.border ? t.border.rx : 12}
              fill={t.gradient ? `url(#bp-${theme})` : t.rows[0]}
              stroke={t.border ? t.border.color : 'none'}
              strokeWidth={t.border ? t.border.width : 0}
            />
          )}

          {/* Green accent stripe down the left edge. */}
          {t.leftStripe ? <Rect x="0" y="0" width="8" height={VIEWBOX_H} fill={t.leftStripe} /> : null}

          {/* Row divider */}
          {t.divider ? <Rect x="0" y={ROW_H + ROW_GAP / 2 - 1} width={VIEWBOX_W} height="2" fill={t.divider} /> : null}

          {/* Gold frame behind the final column (bronze). */}
          {t.finalFrame ? (
            <Rect x={FINAL_X - 6} y="4" width={FINAL_W + 12} height={VIEWBOX_H - 8} rx="10" fill="none" stroke={t.finalFrame} strokeWidth="3" />
          ) : null}

          {renderRow(teamA, seedA, flagA, 0, servingTeam === 'A')}
          {renderRow(teamB, seedB, flagB, 1, servingTeam === 'B')}
        </Svg>

        {/* Pulse over the serving row's mark. */}
        {animated && servingTeam ? (
          <Pulse
            enabled
            style={[
              styles.servePulse,
              {
                left: (SERVE_X - 11) * (width / VIEWBOX_W),
                top: (center(servingTeam === 'A' ? 0 : 1) - 11) * (height / VIEWBOX_H),
                width: 22 * (width / VIEWBOX_W),
                height: 22 * (height / VIEWBOX_H),
                borderRadius: 11 * (width / VIEWBOX_W),
                borderColor: t.serveColor,
              },
            ]}
          />
        ) : null}
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  servePulse: { position: 'absolute', borderWidth: 2 },
});

export default BroadcastPro;
