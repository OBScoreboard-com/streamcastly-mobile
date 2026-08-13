import React, {forwardRef} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import Svg, {Rect, Defs, LinearGradient, RadialGradient, Stop, Line, Polygon, G} from 'react-native-svg';
import {BROADCAST_BODY} from './overlayFonts';
import {AnimatedEntrance, ShimmerSweep} from './anim';

/**
 * StreamStartingCard — full-frame countdown card. Two themes from the Figma
 * Common set: `dark` (navy gradient + faint grid + centre glow) and `red`
 * (navy with angled red corner accents). `time` is the live MM:SS string the
 * StreamScreen ticks down once a second.
 */
const VB_W = 1600;
const VB_H = 900;

function Grid() {
  const lines = [];
  for (let x = 100; x < VB_W; x += 100) lines.push(<Line key={`v${x}`} x1={x} y1="0" x2={x} y2={VB_H} stroke="rgba(255,255,255,0.035)" strokeWidth="1.5" />);
  for (let y = 100; y < VB_H; y += 100) lines.push(<Line key={`h${y}`} x1="0" y1={y} x2={VB_W} y2={y} stroke="rgba(255,255,255,0.035)" strokeWidth="1.5" />);
  return <G>{lines}</G>;
}

const StreamStartingCard = forwardRef(function StreamStartingCard(
  {
    title = 'STREAM STARTING IN',
    time = '02:43',
    note = 'Please wait — we’ll be live shortly',
    theme = 'dark',
    width = 640,
    animated = true,
    fullBleed = false,
  },
  ref,
) {
  const height = Math.round((width * 9) / 16);
  const red = theme === 'red';
  const titleSize = Math.round(width * 0.05);
  const timeSize = Math.round(width * 0.13);
  const noteSize = Math.round(width * 0.024);

  // Full-bleed: fill the parent (the on-screen area or the 16:9 capture frame)
  // and let the SVG cover it, so the centred text sits at the true centre of
  // whatever it's covering — not inside a fixed 16:9 box.
  const sizeStyle = fullBleed ? StyleSheet.absoluteFill : {width, height};

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={28} style={fullBleed ? styles.fill : {width, height}}>
      <View ref={ref} collapsable={false} style={[styles.frame, sizeStyle, fullBleed ? styles.fullBleed : null]}>
        <Svg
          style={fullBleed ? StyleSheet.absoluteFill : null}
          width={fullBleed ? '100%' : width}
          height={fullBleed ? '100%' : height}
          preserveAspectRatio={fullBleed ? 'xMidYMid slice' : 'xMidYMid meet'}
          viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <Defs>
            <LinearGradient id="ssc-bg" x1="0" y1="0" x2="0.3" y2="1">
              <Stop offset="0" stopColor={red ? '#0d1430' : '#0c1530'} />
              <Stop offset="1" stopColor={red ? '#070a18' : '#070b18'} />
            </LinearGradient>
            <RadialGradient id="ssc-glow" cx="50%" cy="48%" rx="60%" ry="70%">
              <Stop offset="0" stopColor={red ? '#2a3a78' : '#1d3b86'} stopOpacity="0.45" />
              <Stop offset="1" stopColor="#000000" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width={VB_W} height={VB_H} rx="20" fill="url(#ssc-bg)" />
          <Grid />
          <Rect x="0" y="0" width={VB_W} height={VB_H} rx="20" fill="url(#ssc-glow)" />
          {red ? (
            <G>
              <Polygon points={`${VB_W - 360},0 ${VB_W},0 ${VB_W},260`} fill="#b51d1d" />
              <Polygon points={`${VB_W - 250},0 ${VB_W},0 ${VB_W},180`} fill="#e02a2a" />
              <Polygon points={`0,${VB_H} 0,${VB_H - 260} 360,${VB_H}`} fill="#b51d1d" />
              <Polygon points={`0,${VB_H} 0,${VB_H - 180} 250,${VB_H}`} fill="#e02a2a" />
            </G>
          ) : null}
        </Svg>

        <View style={styles.center} pointerEvents="none">
          <Text style={[styles.title, {fontSize: titleSize}]}>{title}</Text>
          <Text style={[styles.time, {fontSize: timeSize}]}>{time}</Text>
          {note ? <Text style={[styles.note, {fontSize: noteSize}]}>{note}</Text> : null}
        </View>

        {animated ? (
          <View style={styles.shimmerClip} pointerEvents="none">
            <ShimmerSweep enabled width={width} height={height} period={3800} color="rgba(255,255,255,0.08)" />
          </View>
        ) : null}
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  frame: {overflow: 'hidden', borderRadius: 10, justifyContent: 'center'},
  fill: {...StyleSheet.absoluteFillObject},
  fullBleed: {borderRadius: 0},
  center: {...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24},
  title: {color: '#c7d2e8', fontFamily: BROADCAST_BODY, fontWeight: '800', letterSpacing: 3, marginBottom: 8},
  time: {color: '#ffffff', fontFamily: BROADCAST_BODY, fontWeight: '900', letterSpacing: 2},
  note: {color: '#8fa0c0', fontFamily: BROADCAST_BODY, fontWeight: '600', letterSpacing: 1, marginTop: 14},
  shimmerClip: {...StyleSheet.absoluteFillObject, overflow: 'hidden'},
});

export default StreamStartingCard;
