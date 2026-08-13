import React, { forwardRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Rect, Defs, LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import {BROADCAST_BODY} from './overlayFonts';
import { AnimatedEntrance } from './anim';

const VB_W = 1600;
const VB_H = 900;

const THEMES = {
  dark: {
    bgFrom: '#060913',
    bgTo: '#0d1424',
    glowColor: '#4D76F4',
    glowOpacity: '0.22',
    badgeBg: 'rgba(77,118,244,0.12)',
    badgeText: '#4D76F4',
    dotColor: '#4D76F4',
    borderColor: 'rgba(255,255,255,0.06)',
  },
  blue: {
    bgFrom: '#021b3d',
    bgTo: '#09162e',
    glowColor: '#00e5ff',
    glowOpacity: '0.18',
    badgeBg: 'rgba(0,229,255,0.12)',
    badgeText: '#00e5ff',
    dotColor: '#00e5ff',
    borderColor: 'rgba(0,229,255,0.15)',
  },
  green: {
    bgFrom: '#00201c',
    bgTo: '#00302b',
    glowColor: '#07f49e',
    glowOpacity: '0.15',
    badgeBg: 'rgba(7,244,158,0.12)',
    badgeText: '#07f49e',
    dotColor: '#07f49e',
    borderColor: 'rgba(7,244,158,0.15)',
  },
};

const StreamStartingMinimal = forwardRef(function StreamStartingMinimal(
  {
    title = 'STREAM STARTING SOON',
    time = '00:00',
    note = 'Please wait — we’ll be live shortly',
    theme = 'dark',
    width = 640,
    animated = true,
    fullBleed = false,
  },
  ref,
) {
  const t = THEMES[theme] || THEMES.dark;
  const height = Math.round((width * 9) / 16);

  const titleSize = Math.round(width * 0.028);
  const timeSize = Math.round(width * 0.075);
  const noteSize = Math.round(width * 0.016);

  const sizeStyle = fullBleed ? StyleSheet.absoluteFill : { width, height };

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={24} style={fullBleed ? styles.fill : { width, height }}>
      <View ref={ref} collapsable={false} style={[styles.frame, sizeStyle, fullBleed ? styles.fullBleed : null]}>
        <Svg
          style={fullBleed ? StyleSheet.absoluteFill : null}
          width={fullBleed ? '100%' : width}
          height={fullBleed ? '100%' : height}
          preserveAspectRatio={fullBleed ? 'xMidYMid slice' : 'xMidYMid meet'}
          viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <Defs>
            <LinearGradient id="ssm-bg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.bgFrom} />
              <Stop offset="1" stopColor={t.bgTo} />
            </LinearGradient>
            <RadialGradient id="ssm-glow" cx="50%" cy="50%" rx="55%" ry="55%">
              <Stop offset="0" stopColor={t.glowColor} stopOpacity={t.glowOpacity} />
              <Stop offset="1" stopColor="#000000" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#ssm-bg)" />
          <Rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#ssm-glow)" />
          {/* Subtle minimal thin inner border */}
          <Rect x="40" y="40" width={VB_W - 80} height={VB_H - 80} rx="12" fill="none" stroke={t.borderColor} strokeWidth="2" />
        </Svg>

        <View style={styles.center} pointerEvents="none">
          <View style={[styles.badge, { backgroundColor: t.badgeBg }]}>
            <View style={[styles.dot, { backgroundColor: t.dotColor }]} />
            <Text style={[styles.badgeText, { color: t.badgeText }]}>UPCOMING</Text>
          </View>
          <Text style={[styles.time, { fontSize: timeSize }]}>{time}</Text>
          <Text style={[styles.title, { fontSize: titleSize }]}>{title}</Text>
          {note ? <Text style={[styles.note, { fontSize: noteSize }]}>{note}</Text> : null}
        </View>
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 10, justifyContent: 'center', backgroundColor: '#060913' },
  fill: { ...StyleSheet.absoluteFillObject },
  fullBleed: { borderRadius: 0 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, marginBottom: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  badgeText: { fontFamily: BROADCAST_BODY, fontWeight: '700', fontSize: 10, letterSpacing: 1 },
  time: { color: '#ffffff', fontFamily: BROADCAST_BODY, fontWeight: '900', letterSpacing: 1, marginBottom: 2 },
  title: { color: '#e5e9f0', fontFamily: BROADCAST_BODY, fontWeight: '800', letterSpacing: 2, marginBottom: 4 },
  note: { color: '#8892b0', fontFamily: BROADCAST_BODY, fontWeight: '500', letterSpacing: 0.5, textAlign: 'center', marginTop: 6 },
});

export default StreamStartingMinimal;
