import React, {useEffect, useRef, useState} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';

// Controller-only toast (NOT burned into the stream). Sits across the top of
// the live screen for ~1.6s after a game/set/match transition so the operator
// gets immediate confirmation that the +1 they just tapped won something.
//
// Re-fires whenever `event.ts` changes — so award-then-undo-then-award shows
// the toast again even though the {type, team} payload is identical.
export default function ScoringToast({event, teamA, teamB}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-40)).current;
  // The currently-displayed event (snapshot). We hold onto the last event
  // during the fade-out so the label doesn't snap back to "" mid-animation.
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!event) return;
    setShown(event);
    opacity.setValue(0);
    translateY.setValue(-40);
    Animated.parallel([
      Animated.timing(opacity, {toValue: 1, duration: 180, useNativeDriver: true}),
      Animated.timing(translateY, {toValue: 0, duration: 220, useNativeDriver: true}),
    ]).start();

    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {toValue: 0, duration: 240, useNativeDriver: true}),
        Animated.timing(translateY, {toValue: -40, duration: 260, useNativeDriver: true}),
      ]).start(() => setShown(null));
    }, 1400);

    return () => clearTimeout(t);
  }, [event?.ts, opacity, translateY]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown) return null;

  const teamName = (shown.team === 'A' ? teamA : teamB) || `Team ${shown.team}`;
  const {label, sublabel, bg} = describe(shown.type, teamName);

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Animated.View style={[styles.toast, {backgroundColor: bg, opacity, transform: [{translateY}]}]}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.sub} numberOfLines={1}>{sublabel}</Text>
      </Animated.View>
    </View>
  );
}

function describe(type, teamName) {
  switch (type) {
    case 'match': return {label: 'MATCH WON', sublabel: teamName, bg: '#D32F2F'};
    case 'set':   return {label: 'SET',       sublabel: teamName, bg: '#EF6C00'};
    case 'game':
    default:     return {label: 'GAME',      sublabel: teamName, bg: '#F9A825'};
  }
}

const styles = StyleSheet.create({
  // Centred near the top of the screen — out of the way of the camera focus
  // area but visible at a glance. Pointer events disabled so it never blocks
  // the score buttons underneath.
  wrap: {
    position: 'absolute',
    top: 56,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  toast: {
    minWidth: 180,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 3},
    elevation: 6,
  },
  label: {color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 2},
  sub: {color: '#fff', fontSize: 12, fontWeight: '600', opacity: 0.9, marginTop: 2},
});
