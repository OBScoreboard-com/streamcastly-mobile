import React from 'react';
import {View} from 'react-native';
import {getTemplate} from './scoreboards';
import {SAMPLE_FLAG_A, SAMPLE_FLAG_B} from '../assets/sample';

// Two sample shapes — tennis-style boards show a point pill + game columns,
// rally boards show per-game point columns. Chosen from the template's sports.
// Sample flags/seeds keep the preview tiles broadcast-complete (never empty).
const TENNIS_SAMPLE = {
  teamA: 'PLAYER A',
  teamB: 'PLAYER B',
  flagA: SAMPLE_FLAG_A,
  flagB: SAMPLE_FLAG_B,
  seedA: '1',
  seedB: '2',
  showPoints: true,
  pointsA: '40',
  pointsB: '30',
  gamesA: 4,
  gamesB: 3,
  setsA: 1,
  setsB: 0,
  sets: [
    {a: 6, b: 4},
    {a: 3, b: 2, current: true},
  ],
  clock: '06:24',
  servingTeam: 'A',
};

const RALLY_SAMPLE = {
  teamA: 'PLAYER A',
  teamB: 'PLAYER B',
  flagA: SAMPLE_FLAG_A,
  flagB: SAMPLE_FLAG_B,
  seedA: '1',
  seedB: '2',
  showPoints: false,
  pointsA: '11',
  pointsB: '8',
  gamesA: 0,
  gamesB: 0,
  setsA: 1,
  setsB: 1,
  sets: [
    {a: 21, b: 19},
    {a: 17, b: 21},
    {a: 11, b: 8, current: true},
  ],
  servingTeam: 'A',
};

/**
 * The sample must carry the same BOX MODEL the live board will get, or the
 * picker misrepresents the overlay: a padel tile would preview without its
 * 15/30/40 box, and a table-tennis tile would preview with one box per game
 * where the real board draws exactly two. See scoring/index.js#scoreCells.
 */
function sampleFor(tpl, sport) {
  const sports = tpl.sports || [];
  const rally = sport
    ? !['padel', 'tennis'].includes(sport)
    : !sports.some(s => s === 'padel' || s === 'tennis');
  if (!rally) {
    return {
      ...TENNIS_SAMPLE,
      boxModel: 'frames',
      cells: [...TENNIS_SAMPLE.sets.map(s => ({a: s.a, b: s.b})), {a: '40', b: '30'}],
    };
  }
  if (sport === 'tabletennis') {
    return {
      ...RALLY_SAMPLE,
      boxModel: 'wonAndLive',
      cells: [{a: 1, b: 1}, {a: 11, b: 8}],
    };
  }
  return {
    ...RALLY_SAMPLE,
    boxModel: 'perGame',
    cells: RALLY_SAMPLE.sets.map(s => ({a: s.a, b: s.b})),
  };
}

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
  sport,
  flagA,
  flagB,
  seedA,
  seedB,
  teamAColor = null,
  teamBColor = null,
  logoA = null,
  logoB = null,
  sponsors,
  style,
}) {
  const tpl = getTemplate(scoreboardId);
  if (!tpl) return null;
  const Component = tpl.component;
  const sample = sampleFor(tpl, sport);
  return (
    <View style={style}>
      <Component
        {...sample}
        {...(tpl.props || {})}
        teamA={teamA?.trim() || sample.teamA}
        teamB={teamB?.trim() || sample.teamB}
        flagA={flagA ?? sample.flagA}
        flagB={flagB ?? sample.flagB}
        seedA={seedA ?? sample.seedA}
        seedB={seedB ?? sample.seedB}
        teamAColor={teamAColor}
        teamBColor={teamBColor}
        logoA={logoA}
        logoB={logoB}
        sponsors={sponsors ?? sample.sponsors}
        width={width}
      />
    </View>
  );
}
