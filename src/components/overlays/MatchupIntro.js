import React, {forwardRef} from 'react';
import {View, Text, Image, StyleSheet} from 'react-native';
import {FONT_FAMILY} from '../../theme/fonts';
import {AnimatedEntrance, PopIn} from './anim';

/**
 * MatchupIntro — pre-match "VS" card (Figma Matchup overlays). `variant`:
 *   'full'  large card with logos, names, venue + time (default)
 *   'lower' compact lower-third strip
 * `animated` slides the two sides in from opposite edges and pops the VS mark.
 * Logos are optional uploaded URLs; absent → a lettered placeholder.
 */
const THEMES = {
  blue: {bg: '#0c2c5a', header: '#103a78', text: '#ffffff', sub: '#bcd2f0', chip: '#0a2550'},
  dark: {bg: '#15161a', header: '#1f2128', text: '#ffffff', sub: '#aeb4c0', chip: '#262932'},
  green: {bg: '#0d2a1c', header: '#12482f', text: '#ffffff', sub: '#9fe3c0', chip: '#0a3a26'},
};

function Logo({uri, name, size}) {
  if (uri) return <Image source={{uri}} style={{width: size, height: size}} resizeMode="contain" />;
  return (
    <View style={[lstyles.ph, {width: size, height: size, borderRadius: size / 2}]}>
      <Text style={[lstyles.phText, {fontSize: size * 0.4}]}>{(name || '?').slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

const MatchupIntro = forwardRef(function MatchupIntro(
  {
    title = 'MATCHUP',
    subtitle = '',
    teamA = 'TEAM A',
    teamB = 'TEAM B',
    logoA = null,
    logoB = null,
    time = '',
    theme = 'blue',
    variant = 'full',
    width = 640,
    animated = true,
  },
  ref,
) {
  const c = THEMES[theme] || THEMES.blue;

  if (variant === 'lower') {
    const h = Math.round(width * 0.12);
    const fs = Math.round(h * 0.3);
    return (
      <AnimatedEntrance enabled={animated} from="bottom" style={{width}}>
        <View ref={ref} collapsable={false} style={[styles.lower, {width, height: h, backgroundColor: c.bg}]}>
          <Logo uri={logoA} name={teamA} size={h * 0.7} />
          <View style={styles.lowerMid}>
            <Text style={[styles.lowerTitle, {color: c.text, fontSize: fs}]} numberOfLines={1}>{teamA} vs {teamB}</Text>
            {time ? <Text style={[styles.lowerSub, {color: c.sub, fontSize: fs * 0.78}]}>{time}</Text> : null}
          </View>
          <Logo uri={logoB} name={teamB} size={h * 0.7} />
        </View>
      </AnimatedEntrance>
    );
  }

  const height = Math.round(((width * 9) / 16) * 0.62);
  const logoSize = Math.round(width * 0.18);
  const titleSize = Math.round(width * 0.035);
  const nameSize = Math.round(width * 0.03);

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={26} style={{width}}>
      <View ref={ref} collapsable={false} style={[styles.card, {width, height, backgroundColor: c.bg}]}>
        <View style={[styles.header, {backgroundColor: c.header}]}>
          <Text style={[styles.title, {color: c.text, fontSize: titleSize}]} numberOfLines={1}>{title}</Text>
        </View>
        {subtitle ? <Text style={[styles.subtitle, {color: c.sub, fontSize: titleSize * 0.7}]}>{subtitle}</Text> : null}

        <View style={styles.body}>
          <AnimatedEntrance enabled={animated} from="left" distance={width * 0.12} duration={560} style={styles.side}>
            <Logo uri={logoA} name={teamA} size={logoSize} />
            <Text style={[styles.name, {color: c.text, fontSize: nameSize}]} numberOfLines={2}>{teamA}</Text>
          </AnimatedEntrance>
          <PopIn enabled={animated} delay={220}>
            <Text style={[styles.vs, {color: c.text, fontSize: titleSize * 1.4}]}>VS</Text>
          </PopIn>
          <AnimatedEntrance enabled={animated} from="right" distance={width * 0.12} duration={560} style={styles.side}>
            <Logo uri={logoB} name={teamB} size={logoSize} />
            <Text style={[styles.name, {color: c.text, fontSize: nameSize}]} numberOfLines={2}>{teamB}</Text>
          </AnimatedEntrance>
        </View>

        {time ? (
          <View style={[styles.footer, {backgroundColor: c.chip}]}>
            <Text style={[styles.footerText, {color: c.text, fontSize: nameSize}]}>{time}</Text>
          </View>
        ) : null}
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  card: {borderRadius: 12, overflow: 'hidden'},
  header: {alignItems: 'center', paddingVertical: 8},
  title: {fontFamily: FONT_FAMILY, fontWeight: '800', letterSpacing: 1.5},
  subtitle: {fontFamily: FONT_FAMILY, fontWeight: '600', textAlign: 'center', marginTop: 6},
  body: {flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 16},
  side: {alignItems: 'center', flex: 1, gap: 8},
  name: {fontFamily: FONT_FAMILY, fontWeight: '800', textAlign: 'center'},
  vs: {fontFamily: FONT_FAMILY, fontWeight: '900', marginHorizontal: 6},
  footer: {alignItems: 'center', paddingVertical: 8},
  footerText: {fontFamily: FONT_FAMILY, fontWeight: '700'},
  lower: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: 8},
  lowerMid: {flex: 1, alignItems: 'center'},
  lowerTitle: {fontFamily: FONT_FAMILY, fontWeight: '800'},
  lowerSub: {fontFamily: FONT_FAMILY, fontWeight: '600', marginTop: 2},
});

const lstyles = StyleSheet.create({
  ph: {backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center'},
  phText: {color: '#fff', fontFamily: FONT_FAMILY, fontWeight: '800'},
});

export default MatchupIntro;
