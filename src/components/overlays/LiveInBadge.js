import React, {forwardRef} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {BROADCAST_BODY} from './overlayFonts';
import {AnimatedEntrance, Pulse} from './anim';

/**
 * LiveInBadge — compact corner badge ("LIVE IN: 5:00") for the pre-roll while
 * the camera already shows the venue. `animated` adds an entrance from the top
 * and a gentle pulse on the time chip.
 */
const LiveInBadge = forwardRef(function LiveInBadge(
  {label = 'LIVE IN:', time = '5:00', width = 180, animated = true},
  ref,
) {
  const fs = Math.round(width * 0.13);
  return (
    <AnimatedEntrance enabled={animated} from="top" distance={14} style={{width}}>
      <View ref={ref} collapsable={false} style={[styles.wrap, {width}]}>
        <Text style={[styles.label, {fontSize: fs * 0.8}]}>{label}</Text>
        <Pulse enabled={animated} min={0.75} scaleTo={1.04} duration={800} style={styles.timeBox}>
          <Text style={[styles.time, {fontSize: fs}]}>{time}</Text>
        </Pulse>
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  wrap: {backgroundColor: '#ffffff', borderRadius: 5, overflow: 'hidden', alignItems: 'center', paddingTop: 4},
  label: {color: '#111111', fontFamily: BROADCAST_BODY, fontWeight: '800', letterSpacing: 1, paddingHorizontal: 8},
  timeBox: {backgroundColor: '#1657c8', alignSelf: 'stretch', alignItems: 'center', marginTop: 3, paddingVertical: 3},
  time: {color: '#ffffff', fontFamily: BROADCAST_BODY, fontWeight: '900'},
});

export default LiveInBadge;
