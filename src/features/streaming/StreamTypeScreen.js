import React, {useState, useCallback} from 'react';
import {View, Text, TouchableOpacity, ScrollView} from 'react-native';
import {SPORT_LIST} from './scoring';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  SectionLabel,
  HelperText,
  Chip,
  ChipRow,
  Button,
  Reveal,
  CheckIcon,
} from '../../components/ui';
import styles from './StreamTypeScreen.styles';

const TYPES = [
  {
    id: 'sports',
    title: 'Stream a Sport',
    subtitle: 'Live scoreboard burned into your broadcast — padel, tennis, badminton, pickleball, ping-pong.',
  },
  {
    id: 'common',
    title: 'Common Stream',
    subtitle: 'Just go live with broadcast graphics — countdown, lower-thirds, subscribe pop-up, matchup intro.',
  },
];

export default function StreamTypeScreen({navigation}) {
  const {palette: t} = useTheme();
  const [type, setType] = useState('sports');
  const [sport, setSport] = useState('padel');

  const handleNext = useCallback(() => {
    if (type === 'common') {
      navigation.navigate('CommonOverlays', {streamType: 'common'});
    } else {
      navigation.navigate('StreamSetup', {streamType: 'sports', sport});
    }
  }, [navigation, type, sport]);

  return (
    <Screen backdrop>
      <ScreenHeader
        title="Go Live"
        subtitle="What are you streaming today?"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {TYPES.map((opt, i) => {
          const active = type === opt.id;
          return (
            <Reveal key={opt.id} delay={i * 70}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setType(opt.id)}
                style={[
                  styles.card,
                  {backgroundColor: t.elevated, borderColor: active ? t.accent : t.hairline},
                  active ? styles.cardActive : null,
                  active ? {shadowColor: t.accent} : null,
                ]}>
                <View style={styles.cardBody}>
                  <Text style={[styles.cardTitle, {color: t.text}]}>{opt.title}</Text>
                  <Text style={[styles.cardSub, {color: t.textMuted}]}>{opt.subtitle}</Text>
                </View>
                {active ? (
                  <View style={[styles.check, {backgroundColor: t.accent}]}>
                    <CheckIcon size={14} color={t.accentOn} strokeWidth={3} />
                  </View>
                ) : null}
              </TouchableOpacity>
            </Reveal>
          );
        })}

        {type === 'sports' ? (
          <Reveal delay={60}>
            <View style={styles.sportSection}>
              <SectionLabel>Choose sport</SectionLabel>
              <HelperText>
                The scoreboards and scoring rules adapt to the sport you pick.
              </HelperText>
              <ChipRow style={styles.sportRow}>
                {SPORT_LIST.map(s => (
                  <Chip
                    key={s.id}
                    label={s.label}
                    active={sport === s.id}
                    onPress={() => setSport(s.id)}
                  />
                ))}
              </ChipRow>
            </View>
          </Reveal>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, {borderTopColor: t.hairline, backgroundColor: t.bg}]}>
        <Button variant="primary" size="lg" onPress={handleNext} style={styles.nextBtn}>
          CONTINUE
        </Button>
      </View>
    </Screen>
  );
}
