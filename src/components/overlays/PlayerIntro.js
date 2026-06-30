import React, {forwardRef} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {FONT_FAMILY} from '../../theme/fonts';
import {AnimatedEntrance, PopIn} from './anim';
import {PhotoBit, FlagBit} from './MediaBits';

/**
 * PlayerIntro — full-frame player introduction card: headshot on the left, then
 * name, national flag + country, and ranking. Photo / flag are bindable image
 * slots that fall back to bundled samples (silhouette + sample flag), so the
 * card is broadcast-complete on add. Replaces the baked title/"VS" web cards
 * for the player-intro use case with real image slots.
 */
const THEMES = {
  blue: {bg: '#0a1f44', panel: '#0c2c5a', text: '#ffffff', sub: '#bcd2f0', accent: '#6fa8ff', chip: '#0a2550'},
  dark: {bg: '#0e1014', panel: '#181b22', text: '#ffffff', sub: '#aeb4c0', accent: '#e8b730', chip: '#22262f'},
  green: {bg: '#08221a', panel: '#0d2a1c', text: '#ffffff', sub: '#9fe3c0', accent: '#46d39a', chip: '#0a3a26'},
};

const PlayerIntro = forwardRef(function PlayerIntro(
  {
    name = 'P. V. Sindhu',
    country = 'India',
    ranking = 'WR #7',
    tournament = '',
    photo = '',
    flag = '',
    theme = 'blue',
    width = 640,
    animated = true,
    fullBleed = false,
  },
  ref,
) {
  const c = THEMES[theme] || THEMES.blue;
  const height = Math.round((width * 9) / 16);
  const photoH = Math.round(height * 0.72);
  const photoW = Math.round(photoH * 0.8);
  const nameSize = Math.round(width * 0.06);
  const subSize = Math.round(width * 0.03);
  const sizeStyle = fullBleed ? StyleSheet.absoluteFill : {width, height};

  return (
    <AnimatedEntrance enabled={animated} from="left" distance={36} style={fullBleed ? styles.fill : {width, height}}>
      <View ref={ref} collapsable={false} style={[styles.frame, sizeStyle, {backgroundColor: c.bg}]}>
        <View style={styles.inner}>
          <PhotoBit uri={photo} width={photoW} height={photoH} radius={14} />
          <View style={styles.info}>
            {tournament ? (
              <Text style={[styles.kicker, {color: c.accent, fontSize: subSize}]} numberOfLines={1}>{tournament.toUpperCase()}</Text>
            ) : null}
            <Text style={[styles.name, {color: c.text, fontSize: nameSize}]} numberOfLines={2}>{name}</Text>
            <View style={styles.countryRow}>
              <FlagBit uri={flag} side="A" size={Math.round(subSize * 1.5)} />
              <Text style={[styles.country, {color: c.sub, fontSize: subSize}]} numberOfLines={1}>{country}</Text>
            </View>
            <PopIn enabled={animated} delay={260}>
              <View style={[styles.rankChip, {backgroundColor: c.chip}]}>
                <Text style={[styles.rank, {color: c.text, fontSize: subSize}]}>{ranking}</Text>
              </View>
            </PopIn>
          </View>
        </View>
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  fill: {...StyleSheet.absoluteFillObject},
  frame: {overflow: 'hidden', borderRadius: 16, justifyContent: 'center'},
  inner: {flexDirection: 'row', alignItems: 'center', gap: 24, paddingHorizontal: '7%'},
  info: {flex: 1, gap: 8},
  kicker: {fontFamily: FONT_FAMILY, fontWeight: '800', letterSpacing: 2},
  name: {fontFamily: FONT_FAMILY, fontWeight: '900', letterSpacing: -0.5},
  countryRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  country: {fontFamily: FONT_FAMILY, fontWeight: '700'},
  rankChip: {alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, marginTop: 2},
  rank: {fontFamily: FONT_FAMILY, fontWeight: '800', letterSpacing: 1},
});

export default PlayerIntro;
