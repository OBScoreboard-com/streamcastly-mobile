import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Linking,
} from 'react-native';
import {listMatches, deleteMatch, subscribeMatches} from './data';
import {useTheme} from '../../theme/ThemeContext';
import {getSport} from '../streaming/scoring';
import {PlatformGlyph} from '../streaming/platformIcons';
import {
  Screen,
  ScreenHeader,
  Card,
  EmptyState,
  Reveal,
  TrashIcon,
  HistoryIcon,
  PlayIcon,
  dialog,
} from '../../components/ui';
import styles from './MatchHistoryScreen.styles';

function formatDuration(sec) {
  if (!sec || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function setSummary(sets) {
  if (!Array.isArray(sets) || sets.length === 0) return '—';
  return sets
    .map(s => {
      // Engine writes {gamesA, gamesB}; older shape used {a, b}. Tolerate both.
      const a = s.gamesA ?? s.a ?? 0;
      const b = s.gamesB ?? s.b ?? 0;
      return s.incomplete ? `${a}-${b}*` : `${a}-${b}`;
    })
    .join(', ');
}

export default function MatchHistoryScreen({navigation}) {
  const {palette: t} = useTheme();
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const items = await listMatches();
      setMatches(items);
    } catch (e) {
      dialog.alert('Load failed', e?.message || 'Could not load match history.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load + realtime subscription (FR-DA-05). The subscription pushes
  // a fresh list whenever a row changes — including changes from other devices.
  useEffect(() => {
    load();
    return subscribeMatches(setMatches);
  }, [load]);

  const handleDelete = useCallback(m => {
    const label = `${m.teamA || 'Team A'} vs ${m.teamB || 'Team B'}`;
    dialog.alert('Delete match', `Delete "${label}"? This can't be undone.`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteMatch(m.id);
            setMatches(prev => prev.filter(x => x.id !== m.id));
          } catch (e) {
            dialog.alert('Delete failed', e?.message || 'Could not delete match.');
          }
        },
      },
    ]);
  }, []);

  const content = useMemo(() => {
    if (loading) {
      return (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      );
    }
    if (matches.length === 0) {
      return (
        <EmptyState
          icon={<HistoryIcon size={40} color={t.accent} strokeWidth={1.75} />}
          title="No matches yet"
          subtitle="Finished matches you choose to save will appear here."
        />
      );
    }
    return (
      <ScrollView
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={t.accent}
          />
        }>
        {matches.map((m, i) => {
          const winnerName =
            m.winner === 'A'
              ? m.teamA || 'Team A'
              : m.winner === 'B'
              ? m.teamB || 'Team B'
              : null;
          // Rally-point sports (badminton, pickleball, table tennis) have no
          // sets — each setHistory entry is a completed game's point score.
          const isRallySport =
            getSport(m.sport || 'padel').currentField === 'points';
          const pills = [
            `${isRallySport ? 'Games' : 'Sets'} ${setSummary(m.setHistory)}`,
            formatDuration(m.durationSec),
            ...(m.goldenPoint ? ['Golden Point'] : []),
          ];
          return (
            <Reveal key={m.id} delay={Math.min(i, 6) * 50}>
              <Card padded={false} style={styles.card}>
                <View
                  style={[
                    styles.rail,
                    {backgroundColor: winnerName ? t.success : t.accent},
                  ]}
                />
                <View style={styles.cardBody}>
                  <View style={styles.cardHeader}>
                    <View style={styles.headerLeft}>
                      <View
                        style={[
                          styles.sportBadge,
                          {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
                        ]}>
                        <Text style={[styles.sportText, {color: t.accent}]}>
                          {(m.sport || 'padel').toUpperCase()}
                        </Text>
                      </View>
                      {m.streamedTo ? (
                        <PlatformGlyph id={m.streamedTo} size={16} accent={t.accent} />
                      ) : null}
                    </View>
                    <Text style={[styles.date, {color: t.textSubtle}]}>
                      {formatDate(m.endedAt)}
                    </Text>
                  </View>
                  <Text style={[styles.teams, {color: t.text}]} numberOfLines={1}>
                    {m.teamA || 'Team A'} vs {m.teamB || 'Team B'}
                  </Text>
                  <View style={styles.metaRow}>
                    {pills.map((p, pi) => (
                      <View
                        key={pi}
                        style={[
                          styles.pill,
                          {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
                        ]}>
                        <Text style={[styles.pillText, {color: t.textSubtle}]}>
                          {p}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {winnerName ? (
                    <View style={styles.winnerRow}>
                      <View style={[styles.winnerDot, {backgroundColor: t.success}]} />
                      <Text style={[styles.winner, {color: t.success}]}>
                        Winner: {winnerName}
                      </Text>
                    </View>
                  ) : null}
                  {m.watchUrl ? (
                    <TouchableOpacity
                      style={styles.watchLink}
                      onPress={() => Linking.openURL(m.watchUrl).catch(() => {})}
                      hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                      <PlayIcon size={13} color={t.accent} />
                      <Text style={[styles.watchText, {color: t.accent}]}>Watch</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <TouchableOpacity
                  style={[styles.deleteBtn, {borderLeftColor: t.hairline}]}
                  onPress={() => handleDelete(m)}
                  activeOpacity={0.7}
                  hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                  <TrashIcon size={18} color={t.danger} />
                </TouchableOpacity>
              </Card>
            </Reveal>
          );
        })}
      </ScrollView>
    );
  }, [loading, matches, refreshing, load, handleDelete, t]);

  return (
    // PUSHED, never tabbed — reached from Settings and from the Streams
    // dashboard's "All". It had no way back at all, and it reserved room for a
    // floating tab bar that is not under it.
    <Screen backdrop>
      <ScreenHeader
        align="left"
        title="Match History"
        subtitle="Your saved matches."
        onBack={() => navigation.goBack()}
      />
      {content}
    </Screen>
  );
}
