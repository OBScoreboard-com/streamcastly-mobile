import React, {forwardRef, useMemo} from 'react';
import {View, StyleSheet} from 'react-native';
import SvgArt, {setText} from './SvgArt';
import tickerArt from '../../assets/overlays/common/liveTickerBar';
import {AnimatedEntrance} from './anim';

/**
 * WatchAlongLower — the exact Figma "Frame 632" LIVE status bar, with the
 * running status line swapped into its <text> node. Slides up on entry.
 */
const WatchAlongLower = forwardRef(function WatchAlongLower(
  {message = 'LIVE · Team A 2–1 Team B · 78′', width = 760, animated = true},
  ref,
) {
  const transforms = useMemo(() => [setText('font-size="35"', message)], [message]);
  return (
    <AnimatedEntrance enabled={animated} from="bottom" style={{width}}>
      <View ref={ref} collapsable={false} style={styles.wrap}>
        <SvgArt xml={tickerArt} width={width} transforms={transforms} />
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  wrap: {backgroundColor: 'transparent'},
});

export default WatchAlongLower;
