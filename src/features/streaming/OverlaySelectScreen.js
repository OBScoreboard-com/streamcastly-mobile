import React, {useState, useCallback, useMemo} from 'react';
import {View, ScrollView, ImageBackground, Text, TouchableOpacity, useWindowDimensions} from 'react-native';
import {TEMPLATES, DEFAULT_TEMPLATE_ID} from '../../components/scoreboards';
import {useTheme} from '../../theme/ThemeContext';
import {Screen, ScreenHeader, HelperText, Button, Reveal, CheckIcon} from '../../components/ui';
import grassBg from '../../assets/padel-court-grass.jpg';
import styles from './OverlaySelectScreen.styles';

const SAMPLE = {
  pointsA: '30',
  pointsB: '15',
  gamesA: 4,
  gamesB: 3,
  setsA: 1,
  setsB: 0,
  servingTeam: 'A',
};

// One overlay per row. Tapping a tile selects it; the bottom action bar
// confirms and moves to the Preview step. The grass background gives the
// user a realistic sense of how the overlay will read on top of a court.
export default function OverlaySelectScreen({route, navigation}) {
  const {palette: t} = useTheme();
  const {width} = useWindowDimensions();

  const params = useMemo(() => route?.params || {}, [route?.params]);
  const [scoreboardId, setScoreboardId] = useState(
    params.initialScoreboardId || DEFAULT_TEMPLATE_ID,
  );

  const handleNext = useCallback(() => {
    navigation.navigate('StreamPreview', {...params, scoreboardId});
  }, [navigation, params, scoreboardId]);

  // Tile width = scroll padding (16) on each side. Scoreboards size off this.
  const tileWidth = Math.max(260, width - 32);
  // Scale the scoreboard so it sits comfortably within the tile without
  // overflowing — most scoreboards render at ~60% tile width to leave the
  // court visible around them, matching the reference design.
  const scoreboardWidth = Math.round(tileWidth * 0.6);

  return (
    <Screen backdrop>
      <ScreenHeader
        title="Pick Overlay"
        subtitle="How the scoreboard sits on the court."
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <HelperText>
          Tap an overlay to preview it on your live camera in the next step.
        </HelperText>

        {TEMPLATES.map((tpl, i) => {
          const Component = tpl.component;
          const active = scoreboardId === tpl.id;
          return (
            <Reveal key={tpl.id} delay={Math.min(i, 6) * 60}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setScoreboardId(tpl.id)}
                style={[
                  styles.tile,
                  {
                    backgroundColor: t.elevated,
                    borderColor: active ? tpl.accent : t.hairline,
                    shadowColor: active ? tpl.accent : t.shadow,
                  },
                  active ? styles.tileActive : styles.tileShadow,
                ]}>
                <View style={[styles.tileHeader, {borderBottomColor: t.hairline}]}>
                  <View style={[styles.dot, {backgroundColor: tpl.accent}]} />
                  <Text style={[styles.tileName, {color: t.text}]} numberOfLines={1}>
                    {tpl.name}
                  </Text>
                  {active ? (
                    <View style={[styles.check, {backgroundColor: tpl.accent}]}>
                      <CheckIcon size={14} color="#fff" strokeWidth={3} />
                    </View>
                  ) : null}
                </View>
                <ImageBackground
                  source={grassBg}
                  style={styles.tileBg}
                  imageStyle={styles.tileBgImage}>
                  <View style={styles.scoreboardWrap}>
                    <Component
                      {...SAMPLE}
                      teamA={params.teamA?.trim() || 'PLAYER A'}
                      teamB={params.teamB?.trim() || 'PLAYER B'}
                      width={scoreboardWidth}
                    />
                  </View>
                </ImageBackground>
              </TouchableOpacity>
            </Reveal>
          );
        })}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {borderTopColor: t.hairline, backgroundColor: t.bg},
        ]}>
        <Button variant="primary" size="lg" onPress={handleNext} style={styles.nextBtn}>
          NEXT: PREVIEW
        </Button>
      </View>
    </Screen>
  );
}
