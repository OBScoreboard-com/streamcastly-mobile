import React, { forwardRef } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, {
  Rect,
  Text as SvgText,
  TSpan,
  Circle,
  Polygon,
  Path,
  Defs,
  LinearGradient,
  Stop,
} from 'react-native-svg';
import FlagMark from './FlagMark';
import {BROADCAST_BODY} from '../overlays/overlayFonts';
import { AnimatedEntrance, Pulse } from '../overlays/anim';

/**
 * BadmintonBoard — two-row broadcast scorebug rebuilt from the six "Badminton
 * Scoreboard" Figma designs (their text was outlined, so these are clean RN/SVG
 * components, not the baked art). Works for any sport: columns come from the
 * board model (scoring/index.js#toBoard) — completed games fill the two game
 * cells and the `current` column is the highlighted final cell.
 *
 * Per row: flag · NAME (seed) · serve indicator · [game][game] · [current].
 * Six looks via `theme`; each varies colours, cell shape and the serve glyph.
 *
 * `animated` (default true) adds an entrance + a pulsing serve mark; the hidden
 * capture copy passes animated={false}.
 */
const VIEWBOX_W = 620;
const VIEWBOX_H = 150;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
const FONT = BROADCAST_BODY;

const PAD = 8;
const ROW_GAP = 4;
const ROW_H = (VIEWBOX_H - ROW_GAP) / 2; // 73
const GAME_W = 62;
const FINAL_W = 66;
const GAP = 4;

const FINAL_X = VIEWBOX_W - PAD - FINAL_W;
const GAME2_X = FINAL_X - GAP - GAME_W;
const GAME1_X = GAME2_X - GAP - GAME_W;
const SERVE_X = GAME1_X - 26;

// shape: cell corner style. serve: glyph drawn next to the serving row.
const THEMES = {
  mono: {
    grad: ['#1d1d20', '#0d0d10'], rowSplit: false,
    name: '#ffffff', seed: '#bdbdc4', serve: 'dot', serveColor: '#eaeaea',
    cellShape: 'rect', cell: '#2a2a31', cellText: '#ffffff',
    finalShape: 'rect', finalFill: '#ffffff', finalText: '#121216',
    border: null, divider: 'rgba(255,255,255,0.10)',
  },
  violet: {
    grad: ['#3a2580', '#281962'], rowSplit: false,
    name: '#ffffff', seed: '#d6c8ff', serve: 'triangle', serveColor: '#bba8ef',
    cellShape: 'rect', cell: '#6a5bd4', cellText: '#ffffff',
    finalShape: 'rect', finalFill: '#473a96', finalText: '#ffffff',
    border: null, divider: 'rgba(255,255,255,0.14)',
  },
  royal: {
    grad: ['#143369', '#0a1942'], rowSplit: false,
    name: '#ffffff', seed: '#cfe0ff', serve: 'shuttle', serveColor: '#ffffff',
    cellShape: 'rect', cell: '#2f9bff', cellText: '#ffffff',
    finalShape: 'rect', finalFill: '#0c2150', finalText: '#ffffff',
    border: null, divider: 'rgba(255,255,255,0.12)',
  },
  green: {
    grad: ['#ffffff', '#eef0ef'], rowSplit: false,
    name: '#16233f', seed: '#46506a', serve: 'triangle', serveColor: '#16233f',
    cellShape: 'rect', cell: '#1f8a3b', cellText: '#ffffff',
    finalShape: 'rect', finalFill: '#ffffff', finalText: '#1f8a3b',
    border: null, divider: 'rgba(0,0,0,0.10)',
  },
  bronze: {
    grad: ['#7a3b16', '#0f4a2e'], rowSplit: true,
    name: '#ecca7e', seed: '#d8b46a', serve: 'triangle', serveColor: '#ecca7e',
    cellShape: 'octagon', cell: 'rgba(0,0,0,0.28)', cellStroke: '#c8a25a', cellText: '#ecca7e',
    finalShape: 'octagon', finalFill: 'rgba(0,0,0,0.32)', finalStroke: '#e6c573', finalText: '#f5e6b0',
    finalFrame: '#e6c573', border: null, divider: 'rgba(0,0,0,0.25)',
  },
  teal: {
    grad: ['#103330', '#0a2421'], rowSplit: false,
    name: '#f2ecae', seed: '#cfd29a', serve: 'shuttle', serveColor: '#ffffff',
    cellShape: 'pill', cell: '#f2ecae', cellText: '#143a36',
    finalShape: 'circle', finalFill: '#143a36', finalText: '#f2ecae',
    border: { color: '#f2ecae', width: 4, rx: 16 }, divider: '#f2ecae',
  },
};

function fitName(name, cap = 14) {
  if (!name) return '';
  return name.length > cap ? name.slice(0, cap - 1) + '…' : name;
}

// 8-point octagon path with a fixed chamfer.
function octagon(x, y, w, h, c = 12) {
  return `M${x + c},${y} L${x + w - c},${y} L${x + w},${y + c} L${x + w},${y + h - c} L${x + w - c},${y + h} L${x + c},${y + h} L${x},${y + h - c} L${x},${y + c} Z`;
}

const BadmintonBoard = forwardRef(function BadmintonBoard(
  {
    teamA = 'PLAYER A',
    teamB = 'PLAYER B',
    sets = [{ a: 0, b: 0, current: true }],
    servingTeam = null,
    flagA = null,
    flagB = null,
    seedA = null,
    seedB = null,
    theme = 'mono',
    width = 460,
    animated = true,
  },
  ref,
) {
  const height = width / ASPECT;
  const t = THEMES[theme] || THEMES.mono;

  // Split columns into the two completed game cells + current. Unplayed game
  // cells show 0-0 (not blank), and finished games fill left-to-right — pad at
  // the END, or game 1's result lands in the game-2 cell.
  const all = sets && sets.length ? sets : [{ a: '', b: '', current: true }];
  const current = all[all.length - 1];
  const completed = all.slice(0, -1).slice(-2);
  while (completed.length < 2) completed.push({ a: 0, b: 0 });

  const rowY = i => i * (ROW_H + ROW_GAP);
  const midY = i => rowY(i) + ROW_H / 2;
  const baseY = i => midY(i) + 12;
  const cellY = i => rowY(i) + 9;
  const cellH = ROW_H - 18;

  const val = (col, side) =>
    col && col[side] != null && col[side] !== '' ? String(col[side]) : '';

  const serveMark = (i, color) => {
    const cx = SERVE_X;
    const cy = midY(i);
    if (t.serve === 'dot') return <Circle cx={cx} cy={cy} r="6" fill={color} />;
    if (t.serve === 'triangle')
      return <Polygon points={`${cx + 7},${cy - 8} ${cx + 7},${cy + 8} ${cx - 8},${cy}`} fill={color} />;
    // shuttle: feather cone + cork
    return (
      <React.Fragment>
        <Path d={`M${cx - 9},${cy - 9} L${cx + 9},${cy - 9} L${cx + 5},${cy + 3} L${cx - 5},${cy + 3} Z`} fill={color} />
        <Circle cx={cx} cy={cy + 6} r="4.5" fill={color} />
      </React.Fragment>
    );
  };

  // One row's cells (two game + final) for row index i.
  const renderCells = i => {
    const side = i === 0 ? 'a' : 'b';
    const y = cellY(i);
    const r = cellH / 2;
    const drawCell = (x, w, shape, fill, stroke, text, value) => (
      <React.Fragment key={`${i}-${x}`}>
        {shape === 'circle' ? (
          <Circle cx={x + w / 2} cy={y + r} r={r} fill={fill} stroke={stroke} strokeWidth={stroke ? 2 : 0} />
        ) : shape === 'octagon' ? (
          <Path d={octagon(x, y, w, cellH)} fill={fill} stroke={stroke} strokeWidth={stroke ? 2 : 0} />
        ) : (
          <Rect x={x} y={y} width={w} height={cellH} rx={shape === 'pill' ? r : 6} fill={fill} stroke={stroke} strokeWidth={stroke ? 2 : 0} />
        )}
        <SvgText x={x + w / 2} y={y + cellH / 2 + 12} fill={text} fontFamily={FONT} fontWeight="800" fontSize="34" textAnchor="middle">
          {value}
        </SvgText>
      </React.Fragment>
    );
    return (
      <React.Fragment>
        {drawCell(GAME1_X, GAME_W, t.cellShape, t.cell, t.cellStroke, t.cellText, val(completed[0], side))}
        {drawCell(GAME2_X, GAME_W, t.cellShape, t.cell, t.cellStroke, t.cellText, val(completed[1], side))}
        {drawCell(FINAL_X, FINAL_W, t.finalShape, t.finalFill, t.finalStroke, t.finalText, val(current, side))}
      </React.Fragment>
    );
  };

  const renderRow = (name, seed, flag, i, serving) => (
    <React.Fragment key={i}>
      {flag ? <FlagMark flag={flag} x={PAD + 6} y={baseY(i)} fontSize={34} /> : null}
      <SvgText x={flag ? PAD + 64 : PAD + 14} y={baseY(i)} fill={t.name} fontFamily={FONT} fontWeight="800" fontSize="30">
        {fitName(name)}
        {seed ? <TSpan fill={t.seed} fontWeight="700" fontSize="26">{`  (${seed})`}</TSpan> : null}
      </SvgText>
      {serving ? serveMark(i, t.serveColor) : null}
      {renderCells(i)}
    </React.Fragment>
  );

  return (
    <AnimatedEntrance enabled={animated} from="bottom" style={{ width, height }}>
      <View ref={ref} style={{ width, height }} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          <Defs>
            <LinearGradient id={`bb-${theme}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.grad[0]} />
              <Stop offset="1" stopColor={t.grad[1]} />
            </LinearGradient>
          </Defs>

          {/* Board background — split per row for the bronze/green theme. */}
          {t.rowSplit ? (
            <>
              <Rect x="0" y={rowY(0)} width={VIEWBOX_W} height={ROW_H} rx="10" fill={t.grad[0]} />
              <Rect x="0" y={rowY(1)} width={VIEWBOX_W} height={ROW_H} rx="10" fill={t.grad[1]} />
            </>
          ) : (
            <Rect
              x="0" y="0" width={VIEWBOX_W} height={VIEWBOX_H}
              rx={t.border ? t.border.rx : 14}
              fill={`url(#bb-${theme})`}
              stroke={t.border ? t.border.color : 'none'}
              strokeWidth={t.border ? t.border.width : 0}
            />
          )}

          {/* Row divider */}
          {t.divider ? (
            <Rect x="0" y={ROW_H + ROW_GAP / 2 - 1} width={VIEWBOX_W} height="2" fill={t.divider} />
          ) : null}

          {/* Gold frame behind the final column (bronze theme). */}
          {t.finalFrame ? (
            <Rect x={FINAL_X - 6} y="4" width={FINAL_W + 12} height={VIEWBOX_H - 8} rx="8" fill="none" stroke={t.finalFrame} strokeWidth="3" />
          ) : null}

          {renderRow(teamA, seedA, flagA, 0, servingTeam === 'A')}
          {renderRow(teamB, seedB, flagB, 1, servingTeam === 'B')}
        </Svg>

        {/* Pulsing ring over the serving row's mark. */}
        {animated && servingTeam ? (
          <Pulse
            enabled
            style={[
              styles.servePulse,
              {
                left: (SERVE_X - 11) * (width / VIEWBOX_W),
                top: (midY(servingTeam === 'A' ? 0 : 1) - 11) * (height / VIEWBOX_H),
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

export default BadmintonBoard;
