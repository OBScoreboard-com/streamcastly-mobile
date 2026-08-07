import React from 'react';
import {View} from 'react-native';
import {Chip, ChipRow, HelperText, SectionLabel} from '../../../components/ui';
import {getSport} from './index';
import styles from './ScoringConfigEditor.styles';

// Padel/tennis share tennis-style scoring (games/sets + deuce); the rally
// sports are configured by their engine defaults.
export const TENNIS_STYLE_SPORTS = ['padel', 'tennis'];

// Option sets mirror the web control panel (lib/_settings/<sport>.tsx) so a
// format that can be configured on the web can be configured here too.
const SETS_OPTIONS = [1, 2, 3, 4];
const FIRST_TO_GAMES_OPTIONS = [4, 6, 8, 9];
const TIEBREAK_TO_OPTIONS = [5, 7, 10];
// Badminton tops out at best-of-5 on the web; pickleball/table tennis go to 9.
const POINTS_OPTIONS_BY_SPORT = {
  badminton: [11, 15, 21, 25],
  pickleball: [11, 15, 19, 21, 25],
  tabletennis: [11, 15, 19, 21, 25],
};
const GAMES_OPTIONS_BY_SPORT = {
  badminton: [1, 2, 3],
  pickleball: [1, 2, 3, 4, 5],
  tabletennis: [1, 2, 3, 4, 5],
};
const POINT_MODES = [
  {value: 'standard', label: 'Standard'},
  {value: 'golden', label: 'Golden'},
  {value: 'star', label: 'Star'},
];

/**
 * Sport-driven scoring configuration fields — the single editor shared by the
 * Stream Detail hub and the onboarding funnel. Renders only the fields (no
 * Card, no section header); the host owns the surface.
 *
 * Contract: `onChange(nextConfigObject)` with the whole config, so hosts can
 * keep it in useState or in a plain answers object alike.
 */
export default function ScoringConfigEditor({
  sport = 'padel',
  scoring = {},
  onChange,
  teamA,
  teamB,
}) {
  const sportMeta = getSport(sport);
  const isTennisStyle = TENNIS_STYLE_SPORTS.includes(sport);
  const patch = p => onChange({...scoring, ...p});

  // Legacy streams persisted only the `goldenPoint` boolean; read through it so
  // an old config lands on the right chip (the engine does the same).
  const pointMode = scoring.pointMode ?? (scoring.goldenPoint ? 'golden' : 'standard');
  const firstToGames = scoring.firstToGames ?? sportMeta.config?.firstToGames ?? 6;
  const pointsOptions = POINTS_OPTIONS_BY_SPORT[sport] ?? [11, 15, 21];
  const gamesOptions = GAMES_OPTIONS_BY_SPORT[sport] ?? [1, 2, 3, 4];

  return (
    <>
      {isTennisStyle ? (
        <>
          {/* Golden/Star are padel formats; tennis always plays advantage. */}
          {sport === 'padel' ? (
            <View style={styles.field}>
              <SectionLabel tone="sub">Point mode</SectionLabel>
              <ChipRow>
                {POINT_MODES.map(m => (
                  <Chip
                    key={m.value}
                    label={m.label}
                    active={pointMode === m.value}
                    onPress={() => patch({pointMode: m.value, goldenPoint: m.value === 'golden'})}
                  />
                ))}
              </ChipRow>
              <HelperText>
                {pointMode === 'golden'
                  ? 'Deuce is sudden death — the next point takes the game.'
                  : pointMode === 'star'
                    ? 'The third deuce becomes a deciding Star Point.'
                    : 'Advantage play — a game needs a two-point lead.'}
              </HelperText>
            </View>
          ) : null}
          <View style={styles.field}>
            <SectionLabel tone="sub">Games to win a set</SectionLabel>
            <ChipRow>
              {FIRST_TO_GAMES_OPTIONS.map(n => (
                <Chip
                  key={n}
                  label={String(n)}
                  active={firstToGames === n}
                  onPress={() => patch({firstToGames: n})}
                />
              ))}
            </ChipRow>
          </View>
          <View style={styles.field}>
            <SectionLabel tone="sub">Match length</SectionLabel>
            <ChipRow>
              {SETS_OPTIONS.map(n => (
                <Chip
                  key={n}
                  label={`Best of ${n * 2 - 1}`}
                  active={(scoring.setsToWin ?? 2) === n}
                  onPress={() => patch({setsToWin: n})}
                />
              ))}
            </ChipRow>
          </View>
          <View style={styles.field}>
            <SectionLabel tone="sub">{`Tiebreak at ${firstToGames}-${firstToGames}`}</SectionLabel>
            <ChipRow>
              <Chip
                label="Tiebreak"
                active={scoring.tiebreak !== false}
                onPress={() => patch({tiebreak: true})}
              />
              <Chip
                label="Play on (2-game lead)"
                active={scoring.tiebreak === false}
                onPress={() => patch({tiebreak: false})}
              />
            </ChipRow>
          </View>
          {scoring.tiebreak !== false ? (
            <View style={styles.field}>
              <SectionLabel tone="sub">Tiebreak points</SectionLabel>
              <ChipRow>
                {TIEBREAK_TO_OPTIONS.map(n => (
                  <Chip
                    key={n}
                    label={`To ${n}`}
                    active={(scoring.tiebreakTo ?? 7) === n}
                    onPress={() => patch({tiebreakTo: n})}
                  />
                ))}
              </ChipRow>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <View style={styles.field}>
            <SectionLabel tone="sub">Points to win a game</SectionLabel>
            <ChipRow>
              {pointsOptions.map(n => (
                <Chip
                  key={n}
                  label={String(n)}
                  active={(scoring.pointsToWin ?? sportMeta.config?.pointsToWin) === n}
                  onPress={() => patch({pointsToWin: n})}
                />
              ))}
            </ChipRow>
            {sport === 'badminton' ? (
              <HelperText>
                {`Win by two, hard cap at ${(scoring.pointsToWin ?? sportMeta.config?.pointsToWin ?? 21) + 9}.`}
              </HelperText>
            ) : null}
          </View>
          <View style={styles.field}>
            <SectionLabel tone="sub">Match length</SectionLabel>
            <ChipRow>
              {gamesOptions.map(n => (
                <Chip
                  key={n}
                  label={`Best of ${n * 2 - 1}`}
                  active={(scoring.gamesToWin ?? sportMeta.config?.gamesToWin ?? 2) === n}
                  onPress={() => patch({gamesToWin: n})}
                />
              ))}
            </ChipRow>
          </View>
        </>
      )}
      {/* Who serves first — engines derive the whole serve rotation from
          this (table tennis alternates off it), so it applies to every
          sport. Defaults to Team A, the engines' historical behaviour. */}
      <View style={styles.field}>
        <SectionLabel tone="sub">First serve</SectionLabel>
        <ChipRow>
          <Chip
            label={teamA || 'Team A'}
            active={(scoring.initialServer ?? 'A') === 'A'}
            onPress={() => patch({initialServer: 'A'})}
          />
          <Chip
            label={teamB || 'Team B'}
            active={scoring.initialServer === 'B'}
            onPress={() => patch({initialServer: 'B'})}
          />
        </ChipRow>
      </View>
    </>
  );
}
