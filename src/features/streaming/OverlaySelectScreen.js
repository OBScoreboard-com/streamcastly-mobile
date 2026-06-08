import React, {useState, useCallback, useMemo} from 'react';
import {View, ScrollView, ImageBackground, Text, TouchableOpacity, useWindowDimensions} from 'react-native';
import {TEMPLATES, DEFAULT_TEMPLATE_ID} from '../../components/scoreboards';
import {useTheme} from '../../theme/ThemeContext';
import {Screen, ScreenHeader, HelperText, Button} from '../../components/ui';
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
    <Screen>
      <ScreenHeader title="Pick Overlay" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <HelperText>
          Tap an overlay to preview it on your live camera in the next step.
        </HelperText>

        {TEMPLATES.map(tpl => {
          const Component = tpl.component;
          const active = scoreboardId === tpl.id;
          return (
            <TouchableOpacity
              key={tpl.id}
              activeOpacity={0.85}
              onPress={() => setScoreboardId(tpl.id)}
              style={[
                styles.tile,
                {borderColor: active ? t.accent : t.border},
                active && {borderWidth: 2},
              ]}>
              <View style={[styles.tileHeader, {borderBottomColor: t.border}]}>
                <View style={[styles.dot, {backgroundColor: tpl.accent}]} />
                <Text style={[styles.tileName, {color: t.text}]} numberOfLines={1}>
                  {tpl.name}
                </Text>
                {active ? (
                  <View style={[styles.check, {backgroundColor: t.accent}]}>
                    <Text style={[styles.checkMark, {color: t.accentOn}]}>✓</Text>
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
          );
        })}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {borderTopColor: t.border, backgroundColor: t.bg},
        ]}>
        <Button variant="primary" size="lg" onPress={handleNext} style={styles.nextBtn}>
          NEXT: PREVIEW
        </Button>
      </View>
    </Screen>
  );
}
