import React from 'react';
import {View, StyleSheet} from 'react-native';
import {getTemplate} from './scoreboards';

const SAMPLE = {
  teamA: 'PLAYER A',
  teamB: 'PLAYER B',
  pointsA: '30',
  pointsB: '15',
  gamesA: 4,
  gamesB: 3,
  setsA: 1,
  setsB: 0,
  servingTeam: 'A',
};

/**
 * Renders a non-interactive preview of the given scoreboard skin using
 * sample data. Shared by TemplateEditorScreen and StreamSetupScreen so
 * users can see what they're picking.
 */
export default function ScoreboardPreview({
  scoreboardId,
  width = 320,
  teamA,
  teamB,
  style,
}) {
  const tpl = getTemplate(scoreboardId);
  if (!tpl) return null;
  const Component = tpl.component;
  return (
    <View style={[styles.wrap, style]}>
      <Component
        {...SAMPLE}
        teamA={teamA?.trim() || SAMPLE.teamA}
        teamB={teamB?.trim() || SAMPLE.teamB}
        width={width}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#1f1f1f',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
