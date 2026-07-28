import React, {useEffect, useRef, useState} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import {CheckIcon, LayersIcon, TrophyIcon} from '../../components/ui';

// Controller-only toast (NOT burned into the stream). Sits across the top of
// the live screen for ~1.6s after a game/set/match transition so the operator
// gets immediate confirmation that the +1 they just tapped won something.
//
// Design: a dark glass pill with a colour-coded icon badge — escalating from a
// green game, to an azure set, to a gold match. Re-fires whenever `event.ts`
// changes, so award-then-undo-then-award shows the toast again.
export default function ScoringToast({event, teamA, teamB, rally = false}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-30)).current;
  const scale = useRef(new Animated.Value(0.92)).current;
  // The currently-displayed event (snapshot). We hold onto the last event
  // during the fade-out so the label doesn't snap back to "" mid-animation.
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!event) return;
    setShown(event);
    opacity.setValue(0);
    translateY.setValue(-30);
    scale.setValue(0.92);
    Animated.parallel([
      Animated.timing(opacity, {toValue: 1, duration: 160, useNativeDriver: true}),
      Animated.spring(translateY, {toValue: 0, useNativeDriver: true, friction: 9, tension: 90}),
      Animated.spring(scale, {toValue: 1, useNativeDriver: true, friction: 8, tension: 90}),
    ]).start();

    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {toValue: 0, duration: 220, useNativeDriver: true}),
        Animated.timing(translateY, {toValue: -24, duration: 240, useNativeDriver: true}),
      ]).start(() => setShown(null));
    }, 1500);

    return () => clearTimeout(t);
  }, [event?.ts, opacity, translateY, scale]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown) return null;

  const teamName = (shown.team === 'A' ? teamA : teamB) || `Team ${shown.team}`;
  const {label, color, Icon} = describe(shown.type, rally);

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Animated.View
        style={[
          styles.toast,
          {borderColor: `${color}55`, shadowColor: color, opacity, transform: [{translateY}, {scale}]},
        ]}>
        <View style={[styles.iconBadge, {backgroundColor: `${color}26`}]}>
          <Icon size={20} color={color} strokeWidth={2.25} />
        </View>
        <View style={styles.textCol}>
          <Text style={[styles.label, {color}]}>{label}</Text>
          <Text style={styles.sub} numberOfLines={1}>{teamName}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

// Colour + icon escalate with the stakes: green game → azure set → gold match.
// Rally-point sports (badminton, pickleball, table tennis) have no sets — the
// engine's 'set' event means a completed game, so label it that way.
function describe(type, rally) {
  switch (type) {
    case 'match':
      return {label: 'MATCH WON', color: '#F59E0B', Icon: TrophyIcon};
    case 'set':
      return {label: rally ? 'GAME WON' : 'SET WON', color: '#C2EF4F', Icon: LayersIcon};
    case 'game':
    default:
      return {label: 'GAME', color: '#22C55E', Icon: CheckIcon};
  }
}

const styles = StyleSheet.create({
  // Centred near the top of the screen — out of the camera focus area but
  // visible at a glance. Pointer events disabled so it never blocks the score
  // buttons underneath.
  wrap: {
    position: 'absolute',
    top: 56,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 200,
    backgroundColor: 'rgba(16,22,30,0.95)',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 11,
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: {width: 0, height: 8},
    elevation: 12,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {flexShrink: 1},
  label: {fontSize: 14, fontWeight: '700', letterSpacing: 0.6},
  sub: {color: '#C5CFD9', fontSize: 13, fontWeight: '600', marginTop: 2},
});
