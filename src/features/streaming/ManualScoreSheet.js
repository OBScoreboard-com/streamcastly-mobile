import React, {useEffect, useState} from 'react';
import {View, Text, Modal, ScrollView, TouchableOpacity, StyleSheet} from 'react-native';
import FrostedPanel from '../../components/ui/FrostedPanel';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {pointModeOf} from './scoring/padel';
import {resolveCap} from './scoring/rallyPoint';

// Manual score correction + quick-set states for the live console. Fixed dark
// styling on purpose — this only ever appears over the live StreamScreen.
//
// Edits a DRAFT copy of the engine state; Apply hands the finalized state back
// (the caller pushes it through useMatchScore.applyState, so Undo can revert).
const TENNIS_SPORTS = ['padel', 'tennis'];
const POINT_LABELS = ['0', '15', '30', '40', 'Ad'];

/** Games needed to take a set — configurable (4/6/8/9), so never hardcode 6. */
const setLength = config => config?.firstToGames ?? 6;

function synthSet(winner, tennis, config) {
  if (tennis) {
    const to = setLength(config);
    const lo = Math.max(0, to - 2);
    return winner === 'A' ? {gamesA: to, gamesB: lo} : {gamesA: lo, gamesB: to};
  }
  const to = config?.pointsToWin ?? 21;
  const lo = Math.max(0, to - 2);
  return winner === 'A' ? {gamesA: to, gamesB: lo} : {gamesA: lo, gamesB: to};
}

// Make the edited draft internally consistent: set history length matches the
// sets totals (synthetic entries fill gaps), match-over recomputed, tiebreak
// fields zeroed when not in one.
function finalizeDraft(draft, config, tennis) {
  const s = {...draft, matchOver: false, winner: null};
  const total = s.setsA + s.setsB;
  let hist = (s.setHistory || []).slice(0, total);
  let winsA = hist.filter(h => h.gamesA > h.gamesB).length;
  let winsB = hist.length - winsA;
  while (winsA < s.setsA) {
    hist = [...hist, synthSet('A', tennis, config)];
    winsA++;
  }
  while (winsB < s.setsB && hist.length < total) {
    hist = [...hist, synthSet('B', tennis, config)];
    winsB++;
  }
  s.setHistory = hist.slice(0, total);

  const winTarget = tennis ? config?.setsToWin ?? 2 : config?.gamesToWin ?? 2;
  if (s.setsA >= winTarget || s.setsB >= winTarget) {
    s.matchOver = true;
    s.winner = s.setsA >= winTarget ? 'A' : 'B';
  }
  if (!tennis) {
    s.gamesA = 0;
    s.gamesB = 0;
  }
  if (!tennis || !s.inTiebreak || s.matchOver) {
    s.inTiebreak = tennis ? s.inTiebreak && !s.matchOver : false;
    if (!s.inTiebreak) {
      s.tiebreakA = 0;
      s.tiebreakB = 0;
    }
  }
  return s;
}

function Stepper({label, value, display, min, max, onChange}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <TouchableOpacity
          style={[styles.stepBtn, value <= min && styles.stepBtnDisabled]}
          disabled={value <= min}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          onPress={() => onChange(value - 1)}>
          <Text style={styles.stepBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={styles.stepValue}>{display ?? String(value)}</Text>
        <TouchableOpacity
          style={[styles.stepBtn, value >= max && styles.stepBtnDisabled]}
          disabled={value >= max}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          onPress={() => onChange(value + 1)}>
          <Text style={styles.stepBtnText}>＋</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function QuickChip({label, onPress, disabled}) {
  return (
    <TouchableOpacity
      style={[styles.quickChip, disabled && styles.stepBtnDisabled]}
      disabled={disabled}
      accessibilityRole="button"
      onPress={onPress}>
      <Text style={styles.quickChipText}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function ManualScoreSheet({
  visible,
  onClose,
  sport = 'padel',
  teamA,
  teamB,
  state,
  config,
  onApply,
}) {
  const insets = useSafeAreaInsets();
  const tennis = TENNIS_SPORTS.includes(sport);
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (visible && state) setDraft({...state});
  }, [visible, state]);

  if (!draft) return null;

  const setsToWin = config?.setsToWin ?? 2;
  const gamesToWin = config?.gamesToWin ?? 2;
  const firstToGames = setLength(config);
  // Golden point has no advantage, so 40 is the top of the ladder. Star point
  // still plays advantage on the first two deuces.
  const golden = pointModeOf(config) === 'golden';
  const maxPointIdx = golden ? 3 : 4;
  // Rally sports: the points stepper stops at the game's hard ceiling.
  const maxRallyPoints = resolveCap(config) ?? (config?.pointsToWin ?? 21) + 9;
  const patch = p => setDraft(d => ({...d, ...p}));

  const setMatchPoint = team => {
    const opp = team === 'A' ? 'B' : 'A';
    patch({
      [`sets${team}`]: setsToWin - 1,
      [`sets${opp}`]: Math.min(draft[`sets${opp}`], setsToWin - 1),
      [`games${team}`]: firstToGames - 1,
      [`games${opp}`]: Math.min(draft[`games${opp}`], firstToGames - 2),
      [`points${team}`]: 3,
      [`points${opp}`]: 0,
      deuceCount: 0,
      inTiebreak: false,
      tiebreakA: 0,
      tiebreakB: 0,
    });
  };

  const startTiebreak = () =>
    patch({
      gamesA: firstToGames,
      gamesB: firstToGames,
      pointsA: 0,
      pointsB: 0,
      deuceCount: 0,
      inTiebreak: true,
      tiebreakA: 0,
      tiebreakB: 0,
    });

  const apply = () => {
    onApply(finalizeDraft(draft, config, tennis));
    onClose();
  };

  const teamRows = [
    {key: 'A', name: teamA || 'Team A'},
    {key: 'B', name: teamB || 'Team B'},
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <TouchableOpacity activeOpacity={1} style={styles.backdrop} onPress={onClose}>
        {/* The app's one modal that was still a flat slab. Every other sheet is
            a FrostedPanel (ui/FrostedPanel.js) — the blur is the material, and
            this one being opaque made it read as a different app's dialog.
            `tone="dark"` because it opens over the live camera, same as the
            other sheets on that screen.

            The responder claim replaces what the TouchableOpacity was for:
            swallowing the tap so it never reaches the backdrop behind, which
            would close the sheet the moment anyone touched inside it. */}
        <FrostedPanel
          tone="dark"
          onStartShouldSetResponder={() => true}
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(18, insets.bottom + 8),
              paddingHorizontal: Math.max(20, insets.left + 8),
            },
          ]}>
          <View style={styles.grip} />
          <Text style={styles.title}>Edit score</Text>

          <ScrollView
            style={styles.scroll}
            showsVerticalScrollIndicator={false}
            bounces={false}>
            {tennis ? (
              <View style={styles.quickRow}>
                <QuickChip
                  label="Start tiebreak"
                  disabled={config?.tiebreak === false || draft.inTiebreak}
                  onPress={startTiebreak}
                />
                {draft.inTiebreak ? (
                  <QuickChip
                    label="Exit tiebreak"
                    onPress={() => patch({inTiebreak: false, tiebreakA: 0, tiebreakB: 0})}
                  />
                ) : null}
                <QuickChip label={`Match point · ${teamA || 'A'}`} onPress={() => setMatchPoint('A')} />
                <QuickChip label={`Match point · ${teamB || 'B'}`} onPress={() => setMatchPoint('B')} />
              </View>
            ) : null}

            {teamRows.map(({key, name}) => (
              <View key={key} style={styles.teamBlock}>
                <Text style={styles.teamName} numberOfLines={1}>
                  {name}
                </Text>
                <View style={styles.steppers}>
                  <Stepper
                    label={tennis ? 'Sets' : 'Games'}
                    value={draft[`sets${key}`]}
                    min={0}
                    max={tennis ? setsToWin : gamesToWin}
                    onChange={v => patch({[`sets${key}`]: v})}
                  />
                  {tennis ? (
                    <Stepper
                      label="Games"
                      value={draft[`games${key}`]}
                      min={0}
                      max={firstToGames + 1}
                      onChange={v => patch({[`games${key}`]: v})}
                    />
                  ) : null}
                  {tennis && draft.inTiebreak ? (
                    <Stepper
                      label="TB points"
                      value={draft[`tiebreak${key}`]}
                      min={0}
                      max={30}
                      onChange={v => patch({[`tiebreak${key}`]: v})}
                    />
                  ) : (
                    <Stepper
                      label="Points"
                      value={draft[`points${key}`]}
                      display={tennis ? POINT_LABELS[draft[`points${key}`]] : undefined}
                      min={0}
                      max={tennis ? maxPointIdx : maxRallyPoints}
                      onChange={v => patch({[`points${key}`]: v})}
                    />
                  )}
                </View>
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} accessibilityRole="button">
              <Text style={styles.cancelText}>CANCEL</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.applyBtn} onPress={apply} accessibilityRole="button">
              <Text style={styles.applyText}>APPLY SCORE</Text>
            </TouchableOpacity>
          </View>
        </FrostedPanel>
      </TouchableOpacity>
    </Modal>
  );
}

// Live-screen fixed dark palette (matches MoreActionsSheet).
const styles = StyleSheet.create({
  backdrop: {flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end'},
  sheet: {
    // No backgroundColor: <FrostedPanel> supplies the surface. A colour here
    // would paint OVER the blur material and undo it.
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    maxHeight: '92%',
  },
  grip: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: {color: '#F4F2EE', fontSize: 16, fontWeight: '700', letterSpacing: 0.3, marginBottom: 12},
  scroll: {flexGrow: 0},
  quickRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14},
  quickChip: {
    backgroundColor: 'rgba(28,126,214,0.18)',
    borderColor: 'rgba(77,171,247,0.5)',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  quickChipText: {color: '#4DABF7', fontSize: 14, fontWeight: '600'},
  teamBlock: {marginBottom: 14},
  teamName: {color: '#C5CFD9', fontSize: 13, fontWeight: '700', letterSpacing: 0.2, marginBottom: 8},
  steppers: {flexDirection: 'row', gap: 14},
  stepper: {flex: 1},
  stepperLabel: {color: '#8A97A5', fontSize: 11, fontWeight: '600', letterSpacing: 0.4, marginBottom: 6},
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  stepBtn: {width: 42, height: 42, alignItems: 'center', justifyContent: 'center'},
  stepBtnDisabled: {opacity: 0.35},
  stepBtnText: {color: '#F4F2EE', fontSize: 20, fontWeight: '700'},
  stepValue: {flex: 1, textAlign: 'center', color: '#F4F2EE', fontSize: 17, fontWeight: '700'},
  footer: {flexDirection: 'row', gap: 12, marginTop: 12},
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
  },
  cancelText: {color: '#C5CFD9', fontSize: 15, fontWeight: '600', letterSpacing: 0.2},
  applyBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#1C7ED6',
    alignItems: 'center',
  },
  applyText: {color: '#fff', fontSize: 15, fontWeight: '700', letterSpacing: 0.2},
});
