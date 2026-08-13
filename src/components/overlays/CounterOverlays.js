import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Rect, Defs, LinearGradient, Stop, Text as SvgText} from 'react-native-svg';
import {BROADCAST_BODY} from './overlayFonts';
import {AnimatedEntrance} from './anim';

/**
 * Countdown counters. The number is the live `time` (MM:SS) the 'timed'
 * behaviour feeds in (renderInstance computes countdownSeconds − tick and
 * re-captures each second), so the count is dynamic in preview AND the burned
 * stream.
 *   LiveInCounter — small top-right "LIVE IN:" badge with a blue number bar
 *                   (positioned top-right by its catalog anchor).
 *
 * The full-screen "stream starting" countdown lives in StreamStartingCounter.js.
 */

// ── Top-right "LIVE IN" badge ────────────────────────────────────────────────
const VB2_W = 380;
const VB2_H = 180;

const LiveInCounter = forwardRef(function LiveInCounter(
  {label = 'LIVE IN:', time = '5:00', width = 320, animated = true},
  ref,
) {
  const height = Math.round((width * VB2_H) / VB2_W);
  return (
    <AnimatedEntrance enabled={animated} from="top" distance={18} style={{width, height}}>
      <View ref={ref} collapsable={false} style={{width, height}}>
        <Svg width={width} height={height} viewBox={`0 0 ${VB2_W} ${VB2_H}`}>
          <Defs>
            <LinearGradient id="li-bg" x1={380} y1={90} x2={0} y2={90} gradientUnits="userSpaceOnUse">
              <Stop stopColor="#A3A3A3" />
              <Stop offset={0.139} stopColor="#ffffff" />
              <Stop offset={0.5} stopColor="#ffffff" />
              <Stop offset={0.875} stopColor="#ffffff" />
              <Stop offset={1} stopColor="#A3A3A3" />
            </LinearGradient>
            <LinearGradient id="li-bar" x1={0} y1={45} x2={375} y2={45} gradientUnits="userSpaceOnUse">
              <Stop stopColor="#002557" />
              <Stop offset={0.25} stopColor="#0045A3" />
              <Stop offset={0.5} stopColor="#002557" />
              <Stop offset={0.745} stopColor="#0045A3" />
              <Stop offset={1} stopColor="#002557" />
            </LinearGradient>
            <LinearGradient id="li-num" x1={190} y1={103} x2={190} y2={158} gradientUnits="userSpaceOnUse">
              <Stop stopColor="#ffffff" />
              <Stop offset={1} stopColor="#999999" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={VB2_W} height={VB2_H} fill="url(#li-bg)" />
          <SvgText x={190} y={56} fill="#000000" fontFamily={BROADCAST_BODY} fontWeight="700" fontSize={42} textAnchor="middle">
            {label}
          </SvgText>
          <Rect x={2} y={88} width={375} height={90} fill="url(#li-bar)" />
          <SvgText x={190} y={152} fill="url(#li-num)" fontFamily={BROADCAST_BODY} fontWeight="800" fontSize={58} textAnchor="middle">
            {time}
          </SvgText>
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export {LiveInCounter};
