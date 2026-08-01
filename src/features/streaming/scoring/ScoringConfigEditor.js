import React from 'react';
import {View} from 'react-native';
import {Chip, ChipRow, SectionLabel} from '../../../components/ui';
import {getSport} from './index';
import styles from './ScoringConfigEditor.styles';

// Padel/tennis share tennis-style scoring (golden point + best-of-sets); the
// rally sports are configured by their engine defaults.
export const TENNIS_STYLE_SPORTS = ['padel', 'tennis'];

const SETS_OPTIONS = [1, 2, 3];
const POINTS_OPTIONS = [11, 15, 21];
const GAMES_OPTIONS = [1, 2, 3, 4];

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

  return (
    <>
      {isTennisStyle ? (
        <>
          <View style={styles.field}>
            <SectionLabel tone="sub">Golden point</SectionLabel>
            <ChipRow>
              <Chip
                label="Off (Advantage)"
                active={!scoring.goldenPoint}
                onPress={() => patch({goldenPoint: false})}
              />
              <Chip
                label="On (Sudden death)"
                active={!!scoring.goldenPoint}
                onPress={() => patch({goldenPoint: true})}
              />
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
            <SectionLabel tone="sub">Tiebreak at 6-6</SectionLabel>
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
                {[7, 10].map(n => (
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
              {POINTS_OPTIONS.map(n => (
                <Chip
                  key={n}
                  label={String(n)}
                  active={(scoring.pointsToWin ?? sportMeta.config?.pointsToWin) === n}
                  onPress={() => patch({pointsToWin: n})}
                />
              ))}
            </ChipRow>
          </View>
          <View style={styles.field}>
            <SectionLabel tone="sub">Match length</SectionLabel>
            <ChipRow>
              {GAMES_OPTIONS.map(n => (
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
