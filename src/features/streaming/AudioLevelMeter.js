import React, {useEffect, useRef} from 'react';
import {View, StyleSheet, Animated} from 'react-native';
import StreamingBridge, {STREAM_EVENTS} from './StreamingBridge';

// Compact vertical-bar meter (4 segments) showing mic input level.
// Segments light up green → yellow → red as level rises.
//
// THE METER LISTENS ITSELF. Native emits onAudioLevel at ~10 Hz while live,
// and putting that on the streaming hook re-rendered the whole live screen
// (two full overlay SVG trees) ten times a second. The Animated.Value is
// written from the event; this component does not setState on each tick.
const SEGMENTS = 4;
const THRESHOLDS = [0.04, 0.18, 0.5, 0.8];
const COLORS = ['#2E7D32', '#7CB342', '#FFA000', '#D32F2F'];

export default function AudioLevelMeter({level, horizontal = false}) {
  const smoothed = useRef(new Animated.Value(level ?? 0)).current;

  useEffect(() => {
    if (level != null) {
      Animated.timing(smoothed, {
        toValue: level,
        duration: 80,
        useNativeDriver: false,
      }).start();
      return undefined;
    }
    const sub = StreamingBridge.addEventListener(STREAM_EVENTS.AUDIO_LEVEL, data => {
      const next = Math.max(0, Math.min(1, Number(data?.level) || 0));
      Animated.timing(smoothed, {
        toValue: next,
        duration: 80,
        useNativeDriver: false,
      }).start();
    });
    return () => sub.remove();
  }, [level, smoothed]);

  return (
    <View
      style={horizontal ? styles.containerH : styles.container}
      pointerEvents="none">
      {Array.from({length: SEGMENTS}).map((_, i) => {
        const threshold = THRESHOLDS[i];
        const color = COLORS[i];
        return (
          <Animated.View
            key={i}
            style={[
              styles.segment,
              {
                backgroundColor: smoothed.interpolate({
                  inputRange: [threshold - 0.01, threshold],
                  outputRange: ['#222', color],
                  extrapolate: 'clamp',
                }),
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'column-reverse',
    height: 60,
    width: 10,
    gap: 2,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 2,
    borderRadius: 3,
  },
  // Horizontal variant for row layouts (live console status row): same four
  // segments, left → right instead of bottom → top.
  containerH: {
    flexDirection: 'row',
    height: 10,
    width: 60,
    gap: 2,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 2,
    borderRadius: 3,
  },
  segment: {
    flex: 1,
    borderRadius: 1,
  },
});
