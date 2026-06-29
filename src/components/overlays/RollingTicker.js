import React, {forwardRef, useMemo} from 'react';
import {View, StyleSheet} from 'react-native';
import SvgArt, {setText} from './SvgArt';
import tickerArt from '../../assets/overlays/common/liveTickerBar';
import {AnimatedEntrance} from './anim';

/**
 * RollingTicker — the exact Figma "Frame 632" LIVE bar. The StreamScreen cycles
 * `message` between configured lines; each new line is keyed so it re-animates
 * (a rolling feel). The message is swapped into the SVG's <text> node.
 */
const RollingTicker = forwardRef(function RollingTicker(
  {message = 'LIVE · Welcome to the stream', width = 760, animated = true},
  ref,
) {
  const transforms = useMemo(() => [setText('font-size="35"', message)], [message]);
  return (
    <AnimatedEntrance enabled={animated} from="bottom" style={{width}}>
      <View ref={ref} collapsable={false} style={styles.wrap}>
        <AnimatedEntrance enabled={animated} key={message} from="bottom" distance={18} duration={420}>
          <SvgArt xml={tickerArt} width={width} transforms={transforms} />
        </AnimatedEntrance>
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  wrap: {backgroundColor: 'transparent', overflow: 'hidden'},
});

export default RollingTicker;
