import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import Svg, {Rect, Text as SvgText, Circle, Defs, LinearGradient, Stop} from 'react-native-svg';
import FlagMark from './FlagMark';
import {BROADCAST_BODY} from '../overlays/overlayFonts';
import {AnimatedEntrance, ShimmerSweep, Pulse} from '../overlays/anim';

/**
 * RacketBug — compact two-row scorebug for the rally sports (badminton,
 * pickleball, table tennis), six colourways via `theme`. Columns come from the
 * board model (scoring/index.js#toBoard); the entry flagged `current` is the
 * live game, drawn as a highlight pill.
 *
 * `animated` (default true) adds an entrance, a shimmer sweep and a pulsing
 * serve dot. The hidden capture copy passes animated={false}.
 */
const VIEWBOX_W = 560;
const VIEWBOX_H = 150;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
const FONT = BROADCAST_BODY;

const ROW_H = 67;
const ROW_GAP = 4;
const TOP = (VIEWBOX_H - (ROW_H * 2 + ROW_GAP)) / 2;
const CELL_W = 52;
const CELL_GAP = 4;
const COLS = 3;
const PAD = 10;

// bg uses a subtle vertical gradient (g0→g1); rows/cells are flat fills.
const THEMES = {
  dark: {g0: '#23232a', g1: '#121216', rowA: '#2b2b31', rowB: '#202024', name: '#ffffff', cell: '#34343b', cur: '#ffffff', curText: '#101014', accent: '#4da3ff'},
  blue: {g0: '#123e7c', g1: '#0a2350', rowA: '#143f78', rowB: '#0e2e5c', name: '#ffffff', cell: '#1c6ccb', cur: '#06305f', curText: '#ffffff', accent: '#7cc0ff'},
  purple: {g0: '#32205c', g1: '#1c1138', rowA: '#3a2266', rowB: '#2c1a50', name: '#ffffff', cell: '#5a3aa0', cur: '#7c4dd6', curText: '#ffffff', accent: '#c4a6ff'},
  green: {g0: '#ffffff', g1: '#f1f1f1', rowA: '#ffffff', rowB: '#ffffff', name: '#143a22', cell: '#1f8a3b', cur: '#0f5f26', curText: '#ffffff', accent: '#1f8a3b'},
  gold: {g0: '#2c2008', g1: '#181103', rowA: '#7a4a16', rowB: '#5a3a12', name: '#ffffff', cell: '#caa24a', cur: '#2e2208', curText: '#f5e6b0', accent: '#e6c25a'},
  cream: {g0: '#f6eed6', g1: '#ece1bf', rowA: '#0f3a26', rowB: '#0c3020', name: '#f5edd0', cell: '#e7dab4', cur: '#0f3a26', curText: '#f5edd0', accent: '#7fd4a6'},
};

function fitName(name, cap = 14) {
  if (!name) return '';
  return name.length > cap ? name.slice(0, cap - 1) + '…' : name;
}

const RacketBug = forwardRef(function RacketBug(
  {
    teamA = 'PLAYER A',
    teamB = 'PLAYER B',
    sets = [{a: 0, b: 0, current: true}],
    servingTeam = null,
    flagA = null,
    flagB = null,
    seedA = null,
    seedB = null,
    theme = 'dark',
    width = 400,
    animated = true,
  },
  ref,
) {
  const scale = width / VIEWBOX_W;
  const height = width / ASPECT;
  const t = THEMES[theme] || THEMES.dark;

  const clusterW = COLS * CELL_W + (COLS - 1) * CELL_GAP;
  const clusterX = VIEWBOX_W - PAD - clusterW;

  const cols = (sets || []).slice(-COLS).map(s => ({...s}));
  // Unplayed columns show 0-0 and finished games fill left-to-right: pad
  // BEFORE the last (current) column so the in-progress score stays rightmost.
  while (cols.length < COLS) cols.splice(Math.max(cols.length - 1, 0), 0, {a: 0, b: 0});

  const rowY = i => TOP + i * (ROW_H + ROW_GAP);
  const midY = i => rowY(i) + ROW_H / 2;
  const baseY = i => midY(i) + 13;

  const renderRow = (name, seed, flag, i, serving) => (
    <React.Fragment key={i}>
      <Rect x={PAD} y={rowY(i)} width={clusterX - PAD - 4} height={ROW_H} rx="6" fill={i === 0 ? t.rowA : t.rowB} />
      {flag ? <FlagMark flag={flag} x={PAD + 12} y={baseY(i)} fontSize={30} /> : null}
      <SvgText x={PAD + (flag ? 56 : 18)} y={baseY(i)} fill={t.name} fontFamily={FONT} fontWeight="800" fontSize="26">
        {fitName(name)}
        {seed ? ` (${seed})` : ''}
      </SvgText>
      {serving ? <Circle cx={clusterX - 22} cy={midY(i)} r="7" fill={t.accent} /> : null}
    </React.Fragment>
  );

  const renderCells = (i, valKey) =>
    cols.map((c, ci) => {
      const x = clusterX + ci * (CELL_W + CELL_GAP);
      const isCur = !!c.current;
      return (
        <React.Fragment key={`${i}-${ci}`}>
          <Rect x={x} y={rowY(i)} width={CELL_W} height={ROW_H} rx={isCur ? 8 : 4} fill={isCur ? t.cur : t.cell} />
          <SvgText x={x + CELL_W / 2} y={baseY(i)} fill={isCur ? t.curText : '#ffffff'} fontFamily={FONT} fontWeight="800" fontSize="28" textAnchor="middle">
            {String(c[valKey])}
          </SvgText>
        </React.Fragment>
      );
    });

  const serveRow = servingTeam === 'A' ? 0 : servingTeam === 'B' ? 1 : null;
  const ringR = 11 * scale;

  return (
    <AnimatedEntrance enabled={animated} from="bottom" style={{width, height}}>
      <View ref={ref} style={[styles.container, {width, height}]} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          <Defs>
            <LinearGradient id={`rb-bg-${theme}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.g0} />
              <Stop offset="1" stopColor={t.g1} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={VIEWBOX_W} height={VIEWBOX_H} rx="14" fill={`url(#rb-bg-${theme})`} />
          {renderRow(teamA, seedA, flagA, 0, servingTeam === 'A')}
          {renderRow(teamB, seedB, flagB, 1, servingTeam === 'B')}
          {renderCells(0, 'a')}
          {renderCells(1, 'b')}
        </Svg>

        {animated ? (
          <View style={[styles.shimmerClip, {borderRadius: 14 * scale}]} pointerEvents="none">
            <ShimmerSweep enabled width={width} height={height} period={3400} color="rgba(255,255,255,0.12)" />
          </View>
        ) : null}

        {animated && serveRow !== null ? (
          <Pulse
            enabled
            style={[
              styles.serveRing,
              {borderColor: t.accent, left: (clusterX - 22) * scale - ringR, top: midY(serveRow) * scale - ringR, width: ringR * 2, height: ringR * 2, borderRadius: ringR},
            ]}
          />
        ) : null}
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  container: {backgroundColor: 'transparent', overflow: 'hidden'},
  shimmerClip: {...StyleSheet.absoluteFillObject, overflow: 'hidden'},
  serveRing: {position: 'absolute', borderWidth: 2},
});

export default RacketBug;
