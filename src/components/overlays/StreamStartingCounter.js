import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import Svg, {
  Rect,
  Path,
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
 * StreamStartingCounter — full-screen "be right back" countdown. A dark, lightly
 * textured stage with two clusters of angular shards (bright + dark red, plus a
 * white accent) kicking diagonally out of the top-right and bottom-left corners,
 * a bold title and a big live MM:SS countdown.
 *
 * Driven by the 'timed' behaviour: `time` is recomputed from countdownSeconds
 * every second so it counts down in preview AND in the burned stream. The art is
 * a true 16:9 (1920×1080), so `fullBleed` slices it edge-to-edge with no crop.
 */
const VB_W = 1920;
const VB_H = 1080;

// A 45° parallelogram shard kicking down-left from the top edge: `o` = px in from
// the right corner, `w` = top width, `len` = diagonal length.
function shard(o, w, len) {
  const r = VB_W - o;
  return `M${r} 0 L${r + w} 0 L${r + w - len} ${len} L${r - len} ${len} Z`;
}

// One corner cluster (designed for the top-right). Order is back-to-front so the
// bright reds and the white accent sit over the darker base shards.
const SHARDS = [
  {d: shard(165, 76, 470), fill: '#6f0707'},
  {d: shard(255, 48, 380), fill: '#a30808'},
  {d: shard(120, 30, 300), fill: '#ff2a2a'},
  {d: shard(35, 64, 150), fill: '#e10600'},
  {d: shard(305, 18, 220), fill: '#e10600'},
  {d: shard(78, 46, 270), fill: '#ededed'},
];

function Corner() {
  return (
    <G>
      {SHARDS.map((s, i) => (
        <Path key={i} d={s.d} fill={s.fill} />
      ))}
    </G>
  );
}

// A few faint diagonal scratches for texture.
const SCRATCHES = [
  [120, 60, 520, 360, 0.05],
  [1500, 80, 1850, 380, 0.045],
  [300, 900, 760, 1180, 0.04],
  [1100, 760, 1480, 1080, 0.05],
  [60, 520, 360, 700, 0.035],
  [1600, 520, 1900, 720, 0.04],
];

const StreamStartingCounter = forwardRef(function StreamStartingCounter(
  {title = 'STREAM STARTING', time = '02:43', width = 640, animated = true, fullBleed = false},
  ref,
) {
  const height = Math.round((width * VB_H) / VB_W);
  const sizeStyle = fullBleed ? StyleSheet.absoluteFill : {width, height};

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={24} style={fullBleed ? styles.fill : {width, height}}>
      <View ref={ref} collapsable={false} style={[styles.frame, sizeStyle]}>
        <Svg
          style={fullBleed ? StyleSheet.absoluteFill : null}
          width={fullBleed ? '100%' : width}
          height={fullBleed ? '100%' : height}
          preserveAspectRatio={fullBleed ? 'xMidYMid slice' : 'xMidYMid meet'}
          viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <Defs>
            <LinearGradient id="sc-bg" x1={0} y1={0} x2={0} y2={VB_H} gradientUnits="userSpaceOnUse">
              <Stop stopColor="#0b1020" />
              <Stop offset={1} stopColor="#05070e" />
            </LinearGradient>
            {/* objectBoundingBox % — the rx/ry extension only works in this mode. */}
            <RadialGradient id="sc-vignette" cx="50%" cy="42%" rx="70%" ry="75%">
              <Stop offset={0} stopColor="#16203c" stopOpacity={0.55} />
              <Stop offset={0.6} stopColor="#0b1020" stopOpacity={0} />
              <Stop offset={1} stopColor="#000000" stopOpacity={0.55} />
            </RadialGradient>
            <LinearGradient id="sc-title" x1={960} y1={420} x2={960} y2={520} gradientUnits="userSpaceOnUse">
              <Stop stopColor="#ffffff" />
              <Stop offset={1} stopColor="#cfd3da" />
            </LinearGradient>
          </Defs>

          {/* Stage */}
          <Rect x={0} y={0} width={VB_W} height={VB_H} fill="url(#sc-bg)" />
          <Rect x={0} y={0} width={VB_W} height={VB_H} fill="url(#sc-vignette)" />
          {SCRATCHES.map(([x1, y1, x2, y2, o], i) => (
            <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#ffffff" strokeOpacity={o} strokeWidth={2} />
          ))}

          {/* Corner shards: top-right, and a 180°-mirrored copy bottom-left */}
          <Corner />
          <G transform={`rotate(180 ${VB_W / 2} ${VB_H / 2})`}>
            <Corner />
          </G>

          {/* Title + countdown */}
          <SvgText x={960} y={500} fill="url(#sc-title)" fontFamily={FONT_FAMILY} fontWeight="800" fontSize={104} letterSpacing={6} textAnchor="middle">
            {title}
          </SvgText>
          <SvgText x={960} y={730} fill="#ffffff" fontFamily={FONT_FAMILY} fontWeight="900" fontSize={210} letterSpacing={4} textAnchor="middle">
            {time}
          </SvgText>
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  fill: {...StyleSheet.absoluteFillObject},
  frame: {overflow: 'hidden', backgroundColor: '#05070e'},
});

export default StreamStartingCounter;
