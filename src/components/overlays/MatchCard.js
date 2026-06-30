import React, {forwardRef} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {FONT_FAMILY} from '../../theme/fonts';
import {AnimatedEntrance, PopIn} from './anim';
import {CrestBit, FlagBit, TournamentBit} from './MediaBits';

/**
 * MatchCard — full-frame pre-match card: tournament logo + name up top, two team
 * columns (crest over flag + name) split by a VS mark, venue + date/time along
 * the bottom. Crests, flags and the tournament logo are bindable image slots
 * that fall back to bundled samples, so the card is fully branded on add.
 */
const THEMES = {
  blue: {bg: '#081a3a', panel: '#0c2c5a', text: '#ffffff', sub: '#bcd2f0', accent: '#6fa8ff', vs: '#0a2550'},
  dark: {bg: '#0c0e12', panel: '#181b22', text: '#ffffff', sub: '#aeb4c0', accent: '#e8b730', vs: '#22262f'},
  green: {bg: '#07201a', panel: '#0d2a1c', text: '#ffffff', sub: '#9fe3c0', accent: '#46d39a', vs: '#0a3a26'},
};

function TeamCol({name, crest, flag, side, c, w}) {
  const crestSize = Math.round(w * 0.16);
  const nameSize = Math.round(w * 0.045);
  const flagSize = Math.round(w * 0.032);
  return (
    <View style={styles.team}>
      <CrestBit uri={crest} seed={name} size={crestSize} />
      <View style={styles.teamFlagRow}>
        <FlagBit uri={flag} side={side} size={flagSize} />
        <Text style={[styles.teamName, {color: c.text, fontSize: nameSize}]} numberOfLines={1}>{name}</Text>
      </View>
    </View>
  );
}

const MatchCard = forwardRef(function MatchCard(
  {
    teamA = 'India',
    teamB = 'Indonesia',
    crestA = '',
    crestB = '',
    flagA = '',
    flagB = '',
    tournament = 'World Tour Finals',
    tournamentLogo = '',
    venue = 'Istora Senayan, Jakarta',
    datetime = 'Today · 7:30 PM',
    theme = 'blue',
    width = 640,
    animated = true,
    fullBleed = false,
  },
  ref,
) {
  const c = THEMES[theme] || THEMES.blue;
  const height = Math.round((width * 9) / 16);
  const sizeStyle = fullBleed ? StyleSheet.absoluteFill : {width, height};
  const titleSize = Math.round(width * 0.034);
  const vsSize = Math.round(width * 0.06);
  const metaSize = Math.round(width * 0.026);

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={30} style={fullBleed ? styles.fill : {width, height}}>
      <View ref={ref} collapsable={false} style={[styles.frame, sizeStyle, {backgroundColor: c.bg}]}>
        {/* Tournament header */}
        <View style={styles.header}>
          <TournamentBit uri={tournamentLogo} label="WT" size={Math.round(width * 0.085)} />
          <Text style={[styles.tournament, {color: c.accent, fontSize: titleSize}]} numberOfLines={1}>
            {tournament.toUpperCase()}
          </Text>
        </View>

        {/* Teams */}
        <View style={styles.teams}>
          <TeamCol name={teamA} crest={crestA} flag={flagA} side="A" c={c} w={width} />
          <PopIn enabled={animated} delay={220}>
            <View style={[styles.vsWrap, {backgroundColor: c.vs}]}>
              <Text style={[styles.vs, {color: c.text, fontSize: vsSize}]}>VS</Text>
            </View>
          </PopIn>
          <TeamCol name={teamB} crest={crestB} flag={flagB} side="B" c={c} w={width} />
        </View>

        {/* Meta */}
        <View style={styles.meta}>
          <Text style={[styles.metaText, {color: c.sub, fontSize: metaSize}]} numberOfLines={1}>{venue}</Text>
          <Text style={[styles.metaDot, {color: c.accent, fontSize: metaSize}]}>•</Text>
          <Text style={[styles.metaText, {color: c.sub, fontSize: metaSize}]} numberOfLines={1}>{datetime}</Text>
        </View>
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  fill: {...StyleSheet.absoluteFillObject},
  frame: {overflow: 'hidden', borderRadius: 16, alignItems: 'center', justifyContent: 'space-between', paddingVertical: '6%'},
  header: {alignItems: 'center', gap: 8},
  tournament: {fontFamily: FONT_FAMILY, fontWeight: '800', letterSpacing: 2},
  teams: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: '6%', width: '100%'},
  team: {alignItems: 'center', gap: 10, flex: 1},
  teamFlagRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  teamName: {fontFamily: FONT_FAMILY, fontWeight: '900', letterSpacing: -0.3},
  vsWrap: {width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center'},
  vs: {fontFamily: FONT_FAMILY, fontWeight: '900'},
  meta: {flexDirection: 'row', alignItems: 'center', gap: 10},
  metaText: {fontFamily: FONT_FAMILY, fontWeight: '700'},
  metaDot: {fontWeight: '900'},
});

export default MatchCard;
