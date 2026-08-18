import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import Svg, {Path, Mask, Defs, LinearGradient, Stop, Text as SvgText} from 'react-native-svg';
import {BROADCAST_BODY} from './overlayFonts';
import {AnimatedEntrance, Marquee} from './anim';

/**
 * ScrollingTicker — full-width lower-third tickers whose long status line
 * SCROLLS right→left (marquee). Two supplied designs:
 *   'teal' — navy→teal gradient bar with a cyan "LIVE" block (viewBox 1920×91)
 *   'mono' — #151515 bar with an angled white→grey "LIVE" block (1920×101)
 *
 * The bar/badge are drawn as the exact provided SVG chrome; the message rides
 * on top as an RN <Marquee> (so it can actually scroll and stay editable). The
 * badge label + message are editable fields. The marquee animates smoothly on
 * the on-screen copy and steps via `tick` on the burned/capture copy.
 */
const DESIGNS = {
  teal: {
    vbW: 1920,
    vbH: 91,
    barTop: 0,
    barH: 91,
    msgX: 354,
    msgFont: 45,
    msgColor: '#ffffff',
    badgeText: {x: 94, y: 68.5, size: 60, weight: '700', fill: '#000000'},
  },
  mono: {
    vbW: 1920,
    vbH: 101,
    barTop: 10,
    barH: 91,
    msgX: 354,
    msgFont: 35,
    msgColor: '#ffffff',
    badgeText: {x: 84, y: 78.5, size: 60, weight: '600', fill: '#000000'},
  },
};

function TealChrome({width, height, badge}) {
  const d = DESIGNS.teal;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${d.vbW} ${d.vbH}`}>
      <Defs>
        <LinearGradient id="tt-bg" x1={0} y1={45.5} x2={1920} y2={45.5} gradientUnits="userSpaceOnUse">
          <Stop stopColor="#091D36" />
          <Stop offset={1} stopColor="#052D30" />
        </LinearGradient>
        <LinearGradient id="tt-badge" x1={143.5} y1={0} x2={143.5} y2={91} gradientUnits="userSpaceOnUse">
          <Stop stopColor="#68FEDB" />
          <Stop offset={0.894} stopColor="#3E9883" />
          <Stop offset={1} stopColor="#68FEDB" />
        </LinearGradient>
      </Defs>
      <Path fill="url(#tt-bg)" d="M0 0h1920v91H0z" />
      <Path fill="url(#tt-badge)" d="M0 0h325.451v91H0V0Z" />
      <SvgText x={d.badgeText.x} y={d.badgeText.y} fill={d.badgeText.fill} fontFamily={BROADCAST_BODY} fontWeight={d.badgeText.weight} fontSize={d.badgeText.size}>
        {badge}
      </SvgText>
    </Svg>
  );
}

function MonoChrome({width, height, badge}) {
  const d = DESIGNS.mono;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${d.vbW} ${d.vbH}`}>
      <Defs>
        <LinearGradient id="mt-badge" x1={168.5} y1={10} x2={168.5} y2={101} gradientUnits="userSpaceOnUse">
          <Stop offset={0.5} stopColor="#ffffff" />
          <Stop offset={1} stopColor="#999999" />
        </LinearGradient>
      </Defs>
      <Path fill="#151515" d="M0 10h1920v91H0z" />
      <Mask id="mt-b" width={359} height={111} x={-10} y={0} fill="#000" maskUnits="userSpaceOnUse">
        <Path fill="#fff" d="M-10 0h359v111H-10z" />
        <Path d="M0 10h337l-11.549 91H0V10Z" />
      </Mask>
      <Path fill="url(#mt-badge)" d="M0 10h337l-11.549 91H0V10Z" />
      <Path stroke="#151515" strokeWidth={20} d="M0 10h337l-11.549 91H0V10Z" mask="url(#mt-b)" />
      <SvgText x={d.badgeText.x} y={d.badgeText.y} fill={d.badgeText.fill} fontFamily={BROADCAST_BODY} fontWeight={d.badgeText.weight} fontSize={d.badgeText.size}>
        {badge}
      </SvgText>
    </Svg>
  );
}

const DEFAULT_MESSAGE =
  'LIVE • Team A 2–1 Team B • 78’ | Team A Holding Possession Well As They Look To Close Out The Game While Team B Pushes Forward In Search Of A Late Equalizer';

const ScrollingTicker = forwardRef(function ScrollingTicker(
  {variant = 'teal', message = DEFAULT_MESSAGE, badge = 'LIVE', width = 760, animated = true, tick = 0},
  ref,
) {
  const d = DESIGNS[variant] || DESIGNS.teal;
  const s = width / d.vbW;
  const height = Math.round(d.vbH * s);
  const Chrome = variant === 'mono' ? MonoChrome : TealChrome;

  // Message lane: from msgX to a small right inset, vertically over the bar.
  const left = Math.round(d.msgX * s);
  const top = Math.round(d.barTop * s);
  const laneW = Math.round((d.vbW - d.msgX - 24) * s);
  const laneH = Math.round(d.barH * s);
  const msgFs = Math.round(d.msgFont * s);

  return (
    <AnimatedEntrance enabled={animated} from="bottom" style={{width, height}}>
      <View ref={ref} collapsable={false} style={{width, height}}>
        <Chrome width={width} height={height} badge={badge} />
        <View style={[styles.lane, {left, top}]}>
          <Marquee
            text={message}
            fontSize={msgFs}
            visibleWidth={laneW}
            height={laneH}
            tick={tick}
            enabled={animated}
            textStyle={[styles.msgText, {color: d.msgColor, fontFamily: BROADCAST_BODY, fontSize: msgFs}]}
          />
        </View>
      </View>
    </AnimatedEntrance>
  );
});

// Variant wrappers so each can register as its own catalog overlay (common
// overlays can't carry fixed props through the registry).
export const TickerTeal = forwardRef((p, ref) => <ScrollingTicker ref={ref} variant="teal" {...p} />);
export const TickerMono = forwardRef((p, ref) => <ScrollingTicker ref={ref} variant="mono" {...p} />);

const styles = StyleSheet.create({
  lane: {position: 'absolute', overflow: 'hidden'},
  // Named here even though every call site also passes it: this is a modifier
  // composed into a style array, and the global patch would otherwise fill in
  // the APP's face (theme/fonts.js). It happens to be overridden downstream
  // today — which makes it a trap, not a safeguard, since the protection lives
  // in a different file from the risk.
  msgText: {fontFamily: BROADCAST_BODY, fontWeight: '600'},
});

export default ScrollingTicker;
