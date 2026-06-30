import React, {forwardRef} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {FONT_FAMILY} from '../../theme/fonts';
import {AnimatedEntrance} from './anim';
import {SponsorBit} from './MediaBits';
import {sampleSponsor} from '../../assets/sample';

/**
 * SponsorPanel — a live "OUR PARTNERS" panel with up to three sponsor logo
 * slots. Each empty slot falls back to a sample sponsor wordmark, so the panel
 * looks like a real sponsor graphic the instant it's added. Replaces the baked
 * web-sponsor-display (text-only) with real, bindable image slots.
 */
const THEMES = {
  light: {bg: '#ffffff', head: '#11151c', sub: '#6b7480', divider: '#e6e8ec'},
  dark: {bg: '#12151c', head: '#ffffff', sub: '#aeb4c0', divider: 'rgba(255,255,255,0.12)'},
  blue: {bg: '#0c2c5a', head: '#ffffff', sub: '#bcd2f0', divider: 'rgba(255,255,255,0.16)'},
};

const SponsorPanel = forwardRef(function SponsorPanel(
  {heading = 'OUR PARTNERS', logo1 = '', logo2 = '', logo3 = '', theme = 'light', width = 420, animated = true},
  ref,
) {
  const c = THEMES[theme] || THEMES.light;
  const pad = Math.round(width * 0.045);
  const logoW = Math.round((width - pad * 2 - pad * 2) / 3);
  const logoH = Math.round(logoW * 0.42);
  const headSize = Math.round(width * 0.05);

  const slots = [logo1, logo2, logo3];

  return (
    <AnimatedEntrance enabled={animated} from="right" style={{width}}>
      <View ref={ref} collapsable={false} style={[styles.card, {width, backgroundColor: c.bg, padding: pad}]}>
        <Text style={[styles.head, {color: c.head, fontSize: headSize}]}>{heading}</Text>
        <View style={[styles.divider, {backgroundColor: c.divider}]} />
        <View style={styles.row}>
          {slots.map((uri, i) => (
            <SponsorBit key={i} uri={uri} label={sampleSponsor(i)} width={logoW} height={logoH} />
          ))}
        </View>
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  card: {borderRadius: 14, gap: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: {width: 0, height: 6}},
  head: {fontFamily: FONT_FAMILY, fontWeight: '800', letterSpacing: 1, textAlign: 'center'},
  divider: {height: StyleSheet.hairlineWidth, alignSelf: 'stretch'},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2},
});

export default SponsorPanel;
