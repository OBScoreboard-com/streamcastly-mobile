import React, {useRef, useEffect} from 'react';
import {Animated, Easing, StyleSheet} from 'react-native';

/**
 * Shared premium-motion helpers for scoreboards + overlays.
 *
 * IMPORTANT: the live stream burns in a *captured PNG* of the overlay, so
 * smooth animation can only live on the on-screen / preview copy. Every helper
 * is gated by an `enabled` flag — the hidden ViewShot capture renders with
 * `enabled={false}` so the burned-in frame stays clean and stable.
 */

// Mount entrance: fade + slide + subtle scale. Wrap any overlay's outer view.
export function AnimatedEntrance({
  enabled = true,
  from = 'bottom',
  distance = 22,
  duration = 520,
  delay = 0,
  style,
  children,
}) {
  const p = useRef(new Animated.Value(enabled ? 0 : 1)).current;
  useEffect(() => {
    if (!enabled) {
      p.setValue(1);
      return undefined;
    }
    p.setValue(0);
    const anim = Animated.timing(p, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [enabled, duration, delay, p]);

  const axis = from === 'left' || from === 'right' ? 'translateX' : 'translateY';
  const sign = from === 'top' || from === 'left' ? -1 : 1;
  const transform = [
    {[axis]: p.interpolate({inputRange: [0, 1], outputRange: [sign * distance, 0]})},
    {scale: p.interpolate({inputRange: [0, 1], outputRange: [0.965, 1]})},
  ];
  return (
    <Animated.View style={[style, {opacity: p, transform}]}>{children}</Animated.View>
  );
}

// Soft looping pulse (opacity + scale) — for serve dots / LIVE badges.
export function Pulse({enabled = true, min = 0.55, scaleTo = 1.12, duration = 950, style, children}) {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) {
      p.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, {toValue: 1, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true}),
        Animated.timing(p, {toValue: 0, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true}),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enabled, duration, p]);

  if (!enabled) return <Animated.View style={style}>{children}</Animated.View>;
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: p.interpolate({inputRange: [0, 1], outputRange: [min, 1]}),
          transform: [{scale: p.interpolate({inputRange: [0, 1], outputRange: [1, scaleTo]})}],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

// A diagonal highlight that sweeps across the parent (place inside a relative,
// overflow:hidden container). Adds a moving sheen for a premium feel.
export function ShimmerSweep({enabled = true, width, height, period = 2600, color = 'rgba(255,255,255,0.16)'}) {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, {toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: true}),
        Animated.delay(period - 1100),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enabled, period, p]);

  if (!enabled) return null;
  const bandW = Math.max(40, width * 0.22);
  const translateX = p.interpolate({inputRange: [0, 1], outputRange: [-bandW, width + bandW]});
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {transform: [{translateX}, {skewX: '-18deg'}]},
      ]}>
      <Animated.View style={{width: bandW, height: height * 1.6, marginTop: -height * 0.3, backgroundColor: color}} />
    </Animated.View>
  );
}

// Count-in scale pop for big numbers / VS marks.
export function PopIn({enabled = true, duration = 480, delay = 0, style, children}) {
  const p = useRef(new Animated.Value(enabled ? 0 : 1)).current;
  useEffect(() => {
    if (!enabled) {
      p.setValue(1);
      return undefined;
    }
    p.setValue(0);
    const anim = Animated.spring(p, {toValue: 1, delay, friction: 6, tension: 90, useNativeDriver: true});
    anim.start();
    return () => anim.stop();
  }, [enabled, delay, p]);
  return (
    <Animated.View
      style={[
        style,
        {opacity: p, transform: [{scale: p.interpolate({inputRange: [0, 1], outputRange: [0.6, 1]})}]},
      ]}>
      {children}
    </Animated.View>
  );
}
