import React, { forwardRef, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import SvgArt from './SvgArt';
import { setField } from './WebOverlay';
import { Marquee } from './anim';
import raw_ticker_blue from '../../assets/overlays/web/watch-along-ticker-blue';
import raw_ticker_teal from '../../assets/overlays/web/watch-along-ticker-teal';
import { withOverlayFonts } from './overlayFonts';

// These arts bypass makeWebOverlay, so they resolve their own fonts. Module
// scope = one pass, at import.
const a_watch_along_ticker_blue = withOverlayFonts(raw_ticker_blue);
const a_watch_along_ticker_teal = withOverlayFonts(raw_ticker_teal);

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
  // Strip the static f1 text nodes from the SVG XML so they don't draw under the
  // marquee. Memoised: this ticker re-renders on every 1 Hz tick, and both the
  // strip and the transform below would otherwise re-run the art through a
  // regex each time and hand SvgXml a new string to re-parse.
  const cleanXml = useMemo(
    () => xml.replace(/<text[^>]*data-f="f1"[\s\S]*?<\/text>/g, ''),
    [xml],
  );

  const transforms = useMemo(() => [setField('f2', f2)], [f2]);

  return (
    <View ref={ref} collapsable={false} style={{ width, height }}>
      <SvgArt xml={cleanXml} width={width} transforms={transforms} />
      <View style={[styles.lane, { left, width: laneW, height: laneH }]}>
        <Marquee
          text={f1}
          fontSize={msgFs}
          visibleWidth={laneW}
          height={laneH}
          tick={tick}
          enabled={animated}
          textStyle={[styles.msgText, { fontFamily, fontSize: msgFs, fontWeight }]}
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
  lane: { position: 'absolute', top: 0, overflow: 'hidden', justifyContent: 'center' },
  msgText: { color: '#ffffff' },
});
