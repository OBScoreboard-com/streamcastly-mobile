import React from 'react';
import {View} from 'react-native';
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
 * Renders a non-interactive preview of the given overlay using sample data.
 * No surrounding chrome — the scoreboard component owns its own background,
 * so this stays transparent on cards, dark surfaces, and over live camera.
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
    <View style={style}>
      <Component
        {...SAMPLE}
        teamA={teamA?.trim() || SAMPLE.teamA}
        teamB={teamB?.trim() || SAMPLE.teamB}
        width={width}
      />
    </View>
  );
}
