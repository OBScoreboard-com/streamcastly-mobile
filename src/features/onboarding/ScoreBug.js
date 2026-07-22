import React, {useEffect, useRef, useState} from 'react';
import {View, Text, StyleSheet, Animated, Easing} from 'react-native';
import Svg, {Defs, LinearGradient, Stop, Rect, Line} from 'react-native-svg';
import {useTheme} from '../../theme/ThemeContext';

// The onboarding "live preview" chrome: a court-green hero card that hosts the
// real ScoreboardPreview, plus the chart card and success confetti. Court
// colours are fixed by design (they depict broadcast video output, not app
// chrome).
const COURT = {top: '#3E7D5A', bottom: '#2F6547', line: 'rgba(255,255,255,0.16)'};

export function CourtCard({caption, children}) {
  // Percentage-sized Svg doesn't reliably fill an absolute parent, so measure
  // the card and draw the court at exact pixel size (solid fallback beneath).
  const [dims, setDims] = useState(null);
  return (
    <View
      style={[styles.court, {backgroundColor: COURT.top}]}
      onLayout={e => {
        const {width, height} = e.nativeEvent.layout;
        setDims(d => (d && d.w === width && d.h === height ? d : {w: width, h: height}));
      }}>
      {dims ? (
        <Svg style={StyleSheet.absoluteFill} width={dims.w} height={dims.h}>
          <Defs>
            <LinearGradient id="ob-court" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={COURT.top} />
              <Stop offset="1" stopColor={COURT.bottom} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={dims.w} height={dims.h} fill="url(#ob-court)" />
          <Line x1={dims.w * 0.58} y1={0} x2={dims.w * 0.3} y2={dims.h} stroke={COURT.line} strokeWidth={3} />
          <Line x1={0} y1={dims.h * 0.62} x2={dims.w} y2={dims.h * 0.86} stroke={COURT.line} strokeWidth={2.5} />
        </Svg>
      ) : null}
      {caption ? (
        <View style={styles.capPill}>
          <Text style={styles.capText}>{caption}</Text>
        </View>
      ) : null}
      <View style={styles.bugSlot}>{children}</View>
    </View>
  );
}

// Two-bar comparison card used on the goal-proof / bad-news / good-news steps.
export function ChartCard({bars, note}) {
  const {palette: t} = useTheme();
  return (
    <View style={[styles.chart, {backgroundColor: t.surface, borderColor: t.hairline}]}>
      <View style={styles.bars}>
        {bars.map(b => (
          <View key={b.label} style={styles.barCol}>
            <View style={[styles.bar, {height: b.height, backgroundColor: b.color}]}>
              <Text style={styles.barValue}>{b.value}</Text>
            </View>
            <Text style={[styles.barLabel, {color: t.textSubtle}]}>{b.label}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.chartNote, {color: t.textMuted}]}>{note}</Text>
    </View>
  );
}

// Celebration confetti raining over the court card on the success step.
const CONFETTI_COLORS = ['#10AE56', '#1466FF', '#FFC007', '#E63946', '#7C3AED'];
const PIECES = Array.from({length: 26}, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: (i * 137) % 1300,
  duration: 2400 + ((i * 211) % 1600),
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

function Piece({left, delay, duration, color}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {toValue: 1, duration, easing: Easing.linear, useNativeDriver: true}),
        Animated.timing(v, {toValue: 0, duration: 0, useNativeDriver: true}),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, delay, duration]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.piece,
        {
          left: `${left}%`,
          backgroundColor: color,
          opacity: v.interpolate({inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 0.9, 0.15]}),
          transform: [
            {translateY: v.interpolate({inputRange: [0, 1], outputRange: [-20, 300]})},
            {rotate: v.interpolate({inputRange: [0, 1], outputRange: ['0deg', '560deg']})},
          ],
        },
      ]}
    />
  );
}

export function Confetti() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {PIECES.map((p, i) => (
        <Piece key={i} {...p} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  court: {
    borderRadius: 18,
    overflow: 'hidden',
    minHeight: 190,
    justifyContent: 'flex-end',
    padding: 18,
    paddingBottom: 22,
  },
  capPill: {
    position: 'absolute',
    top: 12,
    left: 14,
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  capText: {color: 'rgba(255,255,255,0.86)', fontSize: 11.5, fontWeight: '700'},
  bugSlot: {alignItems: 'center'},

  chart: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 14,
  },
  bars: {flexDirection: 'row', gap: 34, alignItems: 'flex-end', height: 150},
  barCol: {alignItems: 'center', gap: 8},
  bar: {
    width: 78,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 8,
  },
  barValue: {color: '#FFFFFF', fontSize: 15, fontWeight: '800'},
  barLabel: {fontSize: 12, fontWeight: '600'},
  chartNote: {fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 320},

  piece: {position: 'absolute', top: -20, width: 8, height: 13, borderRadius: 2},
});
