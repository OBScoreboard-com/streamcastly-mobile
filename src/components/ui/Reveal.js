import React, {useEffect, useRef} from 'react';
import {Animated, Easing} from 'react-native';

// Entrance animation primitive: fades + slides its children up into place.
// Compose a staggered reveal by giving sibling Reveals increasing `delay`s.
//
//   <Reveal delay={0}><Logo /></Reveal>
//   <Reveal delay={80}><Heading /></Reveal>
//   <Reveal delay={160}><Form /></Reveal>
//
// Runs once on mount on the native driver (transform + opacity only), so it
// stays at 60fps even while JS is busy. Honour `from` to slide from a
// direction other than below (e.g. `from="bottom"` with a larger `distance`).
export default function Reveal({
  children,
  delay = 0,
  duration = 460,
  distance = 14,
  from = 'bottom',
  style,
}) {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.timing(t, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [t, delay, duration]);

  const axis = from === 'left' || from === 'right' ? 'translateX' : 'translateY';
  const sign = from === 'top' || from === 'left' ? -1 : 1;

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: t,
          transform: [
            {
              [axis]: t.interpolate({
                inputRange: [0, 1],
                outputRange: [sign * distance, 0],
              }),
            },
          ],
        },
      ]}>
      {children}
    </Animated.View>
  );
}
