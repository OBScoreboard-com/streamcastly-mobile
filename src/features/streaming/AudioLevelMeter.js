import React, {useEffect, useRef} from 'react';
import {View, StyleSheet, Animated} from 'react-native';

// Compact vertical-bar meter (4 segments) showing mic input level.
// Segments light up green → yellow → red as level rises. A peak-decay
// indicator (the brightest lit segment) holds for ~600ms so transients
// register visually even if level is bouncy.
const SEGMENTS = 4;
const THRESHOLDS = [0.04, 0.18, 0.5, 0.8];
const COLORS = ['#2E7D32', '#7CB342', '#FFA000', '#D32F2F'];

export default function AudioLevelMeter({level = 0, horizontal = false}) {
  // Smoothed level via Animated for less jitter than driving setState.
  const smoothed = useRef(new Animated.Value(0)).current;
  const peakHoldRef = useRef({value: 0, until: 0});

  useEffect(() => {
    Animated.timing(smoothed, {
      toValue: level,
      duration: 80,
      useNativeDriver: false,
    }).start();
    // Track peak hold purely for visual emphasis.
    const now = Date.now();
    if (level > peakHoldRef.current.value || now > peakHoldRef.current.until) {
      peakHoldRef.current = {value: level, until: now + 600};
    }
  }, [level, smoothed]);

  return (
    <View
      style={horizontal ? styles.containerH : styles.container}
      pointerEvents="none">
      {Array.from({length: SEGMENTS}).map((_, i) => {
        const threshold = THRESHOLDS[i];
        const color = COLORS[i];
        // Each segment is either lit or dim based on the current level.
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
