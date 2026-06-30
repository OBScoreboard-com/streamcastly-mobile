import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import Svg, {Rect, Circle, Polygon, Line, Text as SvgText} from 'react-native-svg';
import FlagMark from './FlagMark';
import {FONT_FAMILY} from '../../theme/fonts';
import {AnimatedEntrance, ShimmerSweep, Pulse} from '../overlays/anim';

/**
 * TierBoard — live rebuild of the three web "tier" scoreboards (Snow Blue Tier,
 * Aqua Slate, Red Classic), which shipped as baked SVG (no live data). This is a
 * compact two-row bug: flag · name (seed) · serve mark · [left][points], with
 * the points cell highlighted. The left cell adapts to the sport: current-set
 * GAMES for tennis-style (showPoints true), GAMES WON for rally sports (which
 * keep gamesA/gamesB at 0 and tally wins in setsA/setsB). The right cell is the
 * current points for both. Names/scores/serve come from the board model
 * (scoring/index.js#toBoard) so it works for any sport; flags via FlagMark
 * (URL → image, emoji → text). Intro: slide-up + a one-pass sheen; the serving
 * row's mark pulses.
 *
 * `theme` selects the colourway/layout: 'blue-tier' | 'aqua-slate' | 'red-classic'.
 */
const VB_W = 520;
const VB_H = 134;
const ASPECT = VB_W / VB_H;
const FONT = FONT_FAMILY;

// Cell centres / rects (shared geometry). Points goes to the left or right cell
// per theme; the other cell shows sets/games won.
const LEFT_CX = 372;
const RIGHT_CX = 448;
const LEFT_RECT = {x: 342, w: 60};
const RIGHT_RECT = {x: 418, w: 60};
const SERVE_CX = 312;
const NAME_X = 56;
const FLAG_X = 18;

const THEMES = {
  'blue-tier': {
    boardBg: '#0062a2',
    name: '#ffffff',
    seed: '#cfe0f3',
    panel: null,
    cellFill: '#ffffff',
    cellAltFill: '#ffffff',
    cellText: '#0a2a44',
    pointsText: '#0062a2',
    pointsSide: 'right',
    serve: 'dot',
    serveColor: '#ffffff',
    divider: 'rgba(255,255,255,0.20)',
  },
  'aqua-slate': {
    boardBg: '#044553',
    name: '#ffffff',
    seed: '#bfe6e0',
    panel: '#117980',
    cellFill: null,
    cellText: '#ffffff',
    pointsText: '#e7ec9e',
    pointsSide: 'right',
    serve: 'dot',
    serveColor: '#e7ec9e',
    divider: 'rgba(255,255,255,0.16)',
  },
  'red-classic': {
    boardBg: '#231f20',
    name: '#ffffff',
    seed: '#b9b3b4',
    panel: null,
    cellFill: '#2c2728',
    cellText: '#ffffff',
    pointsFill: '#ed1c24',
    pointsText: '#ffffff',
    pointsSide: 'left',
    serve: 'triangle',
    serveColor: '#ed1c24',
    divider: 'rgba(255,255,255,0.08)',
  },
};

function fitName(name, cap = 15) {
  if (!name) return '';
  return name.length > cap ? name.slice(0, cap - 1) + '…' : name;
}

const TierBoard = forwardRef(function TierBoard(
  {
    theme = 'blue-tier',
    teamA = 'PLAYER A',
    teamB = 'PLAYER B',
    pointsA = '0',
    pointsB = '0',
    gamesA = 0,
    gamesB = 0,
    setsA = 0,
    setsB = 0,
    servingTeam = null,
    flagA = null,
    flagB = null,
    seedA = null,
    seedB = null,
    showPoints = true,
    width = 460,
    animated = true,
  },
  ref,
) {
  const t = THEMES[theme] || THEMES['blue-tier'];
  const height = width / ASPECT;

  const nameY = i => (i === 0 ? 44 : 110);
  const scoreY = i => (i === 0 ? 45 : 111);
  const serveCY = i => (i === 0 ? 33 : 99);
  const rectY = i => (i === 0 ? 9 : 71);
  const RECT_H = 54;

  const pointsRect = t.pointsSide === 'left' ? LEFT_RECT : RIGHT_RECT;
  const setsRect = t.pointsSide === 'left' ? RIGHT_RECT : LEFT_RECT;
  const pointsCX = t.pointsSide === 'left' ? LEFT_CX : RIGHT_CX;
  const setsCX = t.pointsSide === 'left' ? RIGHT_CX : LEFT_CX;

  const cell = (rect, i, fill) =>
    fill ? <Rect x={rect.x} y={rectY(i)} width={rect.w} height={RECT_H} rx="8" fill={fill} /> : null;

  const renderCellsBg = i => (
    <React.Fragment>
      {/* Aqua: a single teal panel behind both numbers. */}
      {t.panel ? <Rect x={setsRect.x - 4} y={rectY(i)} width={RIGHT_RECT.x + RIGHT_RECT.w - setsRect.x + 8} height={RECT_H} rx="8" fill={t.panel} /> : null}
      {/* Boxed cells (blue tier / red classic). */}
      {cell(setsRect, i, t.cellFill)}
      {cell(pointsRect, i, t.pointsFill || t.cellAltFill || t.cellFill)}
    </React.Fragment>
  );

  // Left cell: current-set games (tennis-style) or games won (rally, where
  // gamesA/gamesB stay 0 and wins live in setsA/setsB). showPoints (= the board
  // has a points pill) is the tennis-style signal.
  const leftA = showPoints ? gamesA : setsA;
  const leftB = showPoints ? gamesB : setsB;

  const renderRow = (name, seed, flag, i, left, points, serving) => (
    <React.Fragment key={i}>
      {renderCellsBg(i)}
      {flag ? <FlagMark flag={flag} x={FLAG_X} y={nameY(i)} fontSize={28} /> : null}
      <SvgText x={flag ? NAME_X : 24} y={nameY(i)} fill={t.name} fontFamily={FONT} fontWeight="800" fontSize="26">
        {fitName(name)}
        {seed ? <SvgText fill={t.seed} fontWeight="700" fontSize="22">{`  (${seed})`}</SvgText> : null}
      </SvgText>

      {/* Serve mark. */}
      {serving && t.serve === 'dot' ? <Circle cx={SERVE_CX} cy={serveCY(i)} r="6" fill={t.serveColor} /> : null}
      {serving && t.serve === 'triangle' ? (
        <Polygon
          points={`${SERVE_CX + 12},${serveCY(i) - 9} ${SERVE_CX + 12},${serveCY(i) + 9} ${SERVE_CX},${serveCY(i)}`}
          fill={t.serveColor}
        />
      ) : null}

      {/* Numbers — left = games / games-won, right = current points. */}
      <SvgText x={setsCX} y={scoreY(i)} fill={t.cellFill ? t.cellText : t.name} fontFamily={FONT} fontWeight="800" fontSize="30" textAnchor="middle">
        {String(left ?? 0)}
      </SvgText>
      <SvgText x={pointsCX} y={scoreY(i)} fill={t.pointsText} fontFamily={FONT} fontWeight="800" fontSize="30" textAnchor="middle">
        {points != null && points !== '' ? String(points) : ''}
      </SvgText>
    </React.Fragment>
  );

  const sx = width / VB_W;
  const sy = height / VB_H;

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={30} style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
          {/* Board background. */}
          <Rect x="6" y="4" width={VB_W - 12} height={VB_H - 8} rx="14" fill={t.boardBg} />
          {/* Row divider. */}
          <Line x1="16" y1={VB_H / 2} x2={VB_W - 16} y2={VB_H / 2} stroke={t.divider} strokeWidth="2" />

          {renderRow(teamA, seedA, flagA, 0, leftA, pointsA, servingTeam === 'A')}
          {renderRow(teamB, seedB, flagB, 1, leftB, pointsB, servingTeam === 'B')}
        </Svg>

        {/* Intro sheen — a premium light sweep across the whole bug. */}
        {animated ? (
          <View style={styles.sheen} pointerEvents="none">
            <ShimmerSweep enabled width={width} height={height} period={5200} color="rgba(255,255,255,0.16)" />
          </View>
        ) : null}

        {/* Pulse over the serving row's mark. */}
        {animated && servingTeam ? (
          <Pulse
            enabled
            style={[
              styles.servePulse,
              {
                borderColor: t.serveColor,
                left: (SERVE_CX - 11) * sx,
                top: (serveCY(servingTeam === 'A' ? 0 : 1) - 11) * sy,
                width: 22 * sx,
                height: 22 * sy,
                borderRadius: 11 * sx,
              },
            ]}
          />
        ) : null}
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  sheen: {...StyleSheet.absoluteFillObject, borderRadius: 14, overflow: 'hidden'},
  servePulse: {position: 'absolute', borderWidth: 2},
});

export default TierBoard;
