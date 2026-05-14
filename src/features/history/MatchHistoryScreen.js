import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import {listMatches, deleteMatch, subscribeMatches} from './data';
import {useTheme} from '../../theme/ThemeContext';
import {Screen, ScreenHeader, Card, EmptyState} from '../../components/ui';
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
      Alert.alert('Load failed', e?.message || 'Could not load match history.');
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
    Alert.alert('Delete match', `Delete "${label}"? This can't be undone.`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteMatch(m.id);
            setMatches(prev => prev.filter(x => x.id !== m.id));
          } catch (e) {
            Alert.alert('Delete failed', e?.message || 'Could not delete match.');
          }
        },
      },
    ]);
  }, []);

  const content = useMemo(() => {
    if (loading) {
      return (
        <View style={{flex: 1, justifyContent: 'center'}}>
          <ActivityIndicator color={t.accent} />
        </View>
      );
    }
    if (matches.length === 0) {
      return (
        <EmptyState
          title="No matches yet"
          subtitle="Finished matches you choose to save will appear here."
        />
      );
    }
    return (
      <ScrollView
        contentContainerStyle={styles.list}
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
        {matches.map(m => {
          const winnerName =
            m.winner === 'A'
              ? m.teamA || 'Team A'
              : m.winner === 'B'
              ? m.teamB || 'Team B'
              : null;
          return (
            <Card key={m.id} padded={false} style={styles.card}>
              <View style={styles.cardBody}>
                <View style={styles.cardHeader}>
                  <Text style={[styles.sportBadge, {color: t.accent}]}>
                    {(m.sport || 'padel').toUpperCase()}
                  </Text>
                  <Text style={[styles.date, {color: t.textSubtle}]}>
                    {formatDate(m.endedAt)}
                  </Text>
                </View>
                <Text style={[styles.teams, {color: t.text}]} numberOfLines={1}>
                  {(m.teamA || 'Team A')} vs {(m.teamB || 'Team B')}
                </Text>
                <Text style={[styles.meta, {color: t.textMuted}]}>
                  Sets {setSummary(m.setHistory)} · {formatDuration(m.durationSec)}
                  {m.goldenPoint ? ' · Golden Point' : ''}
                  {m.streamedTo ? ` · ${m.streamedTo}` : ''}
                </Text>
                {winnerName ? (
                  <Text style={[styles.winner, {color: t.success}]}>
                    Winner: {winnerName}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity
                style={[styles.deleteBtn, {borderLeftColor: t.border}]}
                onPress={() => handleDelete(m)}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <Text style={[styles.deleteText, {color: t.danger}]}>Delete</Text>
              </TouchableOpacity>
            </Card>
          );
        })}
      </ScrollView>
    );
  }, [loading, matches, refreshing, load, handleDelete, t]);

  return (
    <Screen>
      <ScreenHeader title="Match History" onBack={() => navigation.goBack()} />
      {content}
    </Screen>
  );
}
