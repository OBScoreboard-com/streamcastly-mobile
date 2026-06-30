import React, { forwardRef } from 'react';
import { View, StyleSheet } from 'react-native';
import SvgArt from './SvgArt';
import { setField } from './WebOverlay';
import { Marquee } from './anim';
import a_watch_along_ticker_blue from '../../assets/overlays/web/watch-along-ticker-blue';
import a_watch_along_ticker_teal from '../../assets/overlays/web/watch-along-ticker-teal';

export const WatchAlongTicker = forwardRef(function WatchAlongTicker(
  { variant = 'teal', f1 = '', f2 = 'LATEST', width = 760, animated = true, tick = 0 },
  ref,
) {
  const vbW = 1117;
  const vbH = 83;
  const s = width / vbW;
  const height = Math.round(vbH * s);

  const msgX = variant === 'blue' ? 186 : 210;
  const fontFamily = variant === 'blue' ? 'Urbanist' : 'Unbounded';
  const fontWeight = variant === 'blue' ? '600' : '500';

  const left = Math.round(msgX * s);
  const laneW = Math.round((vbW - msgX - 30) * s);
  const laneH = height;
  const msgFs = Math.round(30 * s);

  const xml = variant === 'blue' ? a_watch_along_ticker_blue : a_watch_along_ticker_teal;
  // Strip the static f1 text nodes from the SVG XML so they don't draw under the marquee
  const cleanXml = xml.replace(/<text[^>]*data-f="f1"[\s\S]*?<\/text>/g, '');

  const transforms = [
    setField('f2', f2)
  ];

  return (
    <View ref={ref} collapsable={false} style={{ width, height }}>
      <SvgArt xml={cleanXml} width={width} transforms={transforms} />
      <View style={[styles.lane, { left, top: 0, width: laneW, height: laneH, justifyContent: 'center' }]}>
        <Marquee
          text={f1}
          fontSize={msgFs}
          visibleWidth={laneW}
          height={laneH}
          tick={tick}
          enabled={animated}
          textStyle={{
            color: '#ffffff',
            fontFamily,
            fontSize: msgFs,
            fontWeight,
          }}
        />
      </View>
    </View>
  );
});

export const WatchAlongTickerBlue = forwardRef((props, ref) => (
  <WatchAlongTicker ref={ref} variant="blue" {...props} />
));

export const WatchAlongTickerTeal = forwardRef((props, ref) => (
  <WatchAlongTicker ref={ref} variant="teal" {...props} />
));

const styles = StyleSheet.create({
  lane: { position: 'absolute', overflow: 'hidden' },
});
