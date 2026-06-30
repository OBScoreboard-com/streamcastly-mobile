import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import Svg, {
  Rect,
  Line,
  G,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {FONT_FAMILY} from '../../theme/fonts';
import {AnimatedEntrance} from './anim';

/**
 * Countdown counters. The number is the live `time` (MM:SS) the 'timed'
 * behaviour feeds in (renderInstance computes countdownSeconds − tick and
 * re-captures each second), so the count is dynamic in preview AND the burned
 * stream. Two designs:
 *   StartingSoonCounter — full-screen black grid + blue glow "STREAM STARTING
 *                         SOON" with a big centred countdown.
 *   LiveInCounter       — small top-right "LIVE IN:" badge with a blue number
 *                         bar (positioned top-right by its catalog anchor).
 */

// ── Full-screen "Stream Starting Soon" ───────────────────────────────────────
const VB1_W = 1920;
const VB1_H = 1080;
const CELL_W = 92;
const CELL_H = 83;

function Grid() {
  const lines = [];
  for (let x = CELL_W; x < VB1_W; x += CELL_W) {
    lines.push(<Line key={`v${x}`} x1={x} y1={0} x2={x} y2={VB1_H} stroke="#fff" strokeOpacity={0.06} strokeWidth={2} />);
  }
  for (let y = CELL_H; y < VB1_H; y += CELL_H) {
    lines.push(<Line key={`h${y}`} x1={0} y1={y} x2={VB1_W} y2={y} stroke="#fff" strokeOpacity={0.06} strokeWidth={2} />);
  }
  // A few faintly-lit cells, like the source art.
  const lit = [[2, 1], [8, 1], [4, 2], [11, 3]];
  for (const [cx, cy] of lit) {
    lines.push(<Rect key={`c${cx}-${cy}`} x={cx * CELL_W} y={cy * CELL_H} width={CELL_W} height={CELL_H} fill="#fff" fillOpacity={0.05} />);
  }
  return <G>{lines}</G>;
}

const StartingSoonCounter = forwardRef(function StartingSoonCounter(
  {title = 'STREAM STARTING SOON', time = '02:43', width = 640, animated = true, fullBleed = false},
  ref,
) {
  const height = Math.round((width * VB1_H) / VB1_W);
  const sizeStyle = fullBleed ? StyleSheet.absoluteFill : {width, height};
  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={24} style={fullBleed ? styles.fill : {width, height}}>
      <View ref={ref} collapsable={false} style={[styles.frame, sizeStyle]}>
        <Svg
          style={fullBleed ? StyleSheet.absoluteFill : null}
          width={fullBleed ? '100%' : width}
          height={fullBleed ? '100%' : height}
          preserveAspectRatio={fullBleed ? 'xMidYMid slice' : 'xMidYMid meet'}
          viewBox={`0 0 ${VB1_W} ${VB1_H}`}>
          <Defs>
            {/* objectBoundingBox % (the rx/ry extension only works in this mode —
                userSpaceOnUse + numeric rx/ry throws and the overlay renders blank). */}
            <RadialGradient id="ssc-glow" cx="50%" cy="4%" rx="58%" ry="64%">
              <Stop offset={0} stopColor="#4D76F4" stopOpacity={0.5} />
              <Stop offset={0.55} stopColor="#4D76F4" stopOpacity={0.12} />
              <Stop offset={1} stopColor="#4D76F4" stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id="ssc-title" x1={960} y1={365} x2={960} y2={470} gradientUnits="userSpaceOnUse">
              <Stop offset={0} stopColor="#ffffff" />
              <Stop offset={1} stopColor="#999999" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={VB1_W} height={VB1_H} fill="#000000" />
          <Grid />
          <Rect x={0} y={0} width={VB1_W} height={VB1_H} fill="url(#ssc-glow)" />
          <SvgText x={960} y={448} fill="url(#ssc-title)" fontFamily={FONT_FAMILY} fontWeight="800" fontSize={90} letterSpacing={2} textAnchor="middle">
            {title}
          </SvgText>
          <SvgText x={960} y={650} fill="#ffffff" fontFamily={FONT_FAMILY} fontWeight="800" fontSize={150} textAnchor="middle">
            {time}
          </SvgText>
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

// ── Top-right "LIVE IN" badge ────────────────────────────────────────────────
const VB2_W = 380;
const VB2_H = 180;

const LiveInCounter = forwardRef(function LiveInCounter(
  {label = 'LIVE IN:', time = '5:00', width = 320, animated = true},
  ref,
) {
  const height = Math.round((width * VB2_H) / VB2_W);
  return (
    <AnimatedEntrance enabled={animated} from="top" distance={18} style={{width, height}}>
      <View ref={ref} collapsable={false} style={{width, height}}>
        <Svg width={width} height={height} viewBox={`0 0 ${VB2_W} ${VB2_H}`}>
          <Defs>
            <LinearGradient id="li-bg" x1={380} y1={90} x2={0} y2={90} gradientUnits="userSpaceOnUse">
              <Stop stopColor="#A3A3A3" />
              <Stop offset={0.139} stopColor="#ffffff" />
              <Stop offset={0.5} stopColor="#ffffff" />
              <Stop offset={0.875} stopColor="#ffffff" />
              <Stop offset={1} stopColor="#A3A3A3" />
            </LinearGradient>
            <LinearGradient id="li-bar" x1={0} y1={45} x2={375} y2={45} gradientUnits="userSpaceOnUse">
              <Stop stopColor="#002557" />
              <Stop offset={0.25} stopColor="#0045A3" />
              <Stop offset={0.5} stopColor="#002557" />
              <Stop offset={0.745} stopColor="#0045A3" />
              <Stop offset={1} stopColor="#002557" />
            </LinearGradient>
            <LinearGradient id="li-num" x1={190} y1={103} x2={190} y2={158} gradientUnits="userSpaceOnUse">
              <Stop stopColor="#ffffff" />
              <Stop offset={1} stopColor="#999999" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={VB2_W} height={VB2_H} fill="url(#li-bg)" />
          <SvgText x={190} y={56} fill="#000000" fontFamily={FONT_FAMILY} fontWeight="700" fontSize={42} textAnchor="middle">
            {label}
          </SvgText>
          <Rect x={2} y={88} width={375} height={90} fill="url(#li-bar)" />
          <SvgText x={190} y={152} fill="url(#li-num)" fontFamily={FONT_FAMILY} fontWeight="800" fontSize={58} textAnchor="middle">
            {time}
          </SvgText>
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  fill: {...StyleSheet.absoluteFillObject},
  frame: {overflow: 'hidden', backgroundColor: '#000000'},
});

export {StartingSoonCounter, LiveInCounter};
