import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {listMatches, deleteMatch, subscribeMatches} from '../data/matches';

function formatDuration(sec) {
  if (!sec || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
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
  const insets = useSafeAreaInsets();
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

  // Initial load + realtime subscription (FR-DA-05). The subscription
  // pushes a fresh list whenever a row changes — including changes from
  // other devices signed into the same account.
  useEffect(() => {
    load();
    const unsubscribe = subscribeMatches(setMatches);
    return unsubscribe;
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
            // Optimistic local update — realtime will reconcile soon after.
            setMatches(prev => prev.filter(x => x.id !== m.id));
          } catch (e) {
            Alert.alert('Delete failed', e?.message || 'Could not delete match.');
          }
        },
      },
    ]);
  }, []);

  const empty = !loading && matches.length === 0;

  const content = useMemo(() => {
    if (loading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator color="#D32F2F" />
        </View>
      );
    }
    if (empty) {
      return (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>No matches yet</Text>
          <Text style={styles.emptySubtitle}>
            Finished matches you choose to save will appear here.
          </Text>
        </View>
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
            tintColor="#D32F2F"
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
            <View key={m.id} style={styles.card}>
              <View style={styles.cardBody}>
                <View style={styles.cardHeader}>
                  <Text style={styles.sportBadge}>{(m.sport || 'padel').toUpperCase()}</Text>
                  <Text style={styles.date}>{formatDate(m.endedAt)}</Text>
                </View>
                <Text style={styles.teams} numberOfLines={1}>
                  {(m.teamA || 'Team A')} vs {(m.teamB || 'Team B')}
                </Text>
                <Text style={styles.meta}>
                  Sets {setSummary(m.setHistory)} · {formatDuration(m.durationSec)}
                  {m.goldenPoint ? ' · Golden Point' : ''}
                  {m.streamedTo ? ` · ${m.streamedTo}` : ''}
                </Text>
                {winnerName ? (
                  <Text style={styles.winner}>Winner: {winnerName}</Text>
                ) : null}
              </View>
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDelete(m)}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <Text style={styles.deleteText}>Delete</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    );
  }, [loading, empty, matches, refreshing, load, handleDelete]);

  return (
    <View style={[styles.root, {paddingLeft: insets.left, paddingRight: insets.right}]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Match History</Text>
        <View style={{width: 80}} />
      </View>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0A0A0A'},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 12,
  },
  back: {color: '#bbb', fontSize: 14, fontWeight: '600', width: 80},
  title: {color: '#fff', fontSize: 18, fontWeight: '700', flex: 1, textAlign: 'center'},
  center: {flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40},
  emptyTitle: {color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8},
  emptySubtitle: {color: '#888', fontSize: 13, textAlign: 'center', maxWidth: 320},
  list: {paddingHorizontal: 20, paddingBottom: 40, gap: 10},
  card: {
    backgroundColor: '#161616',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#262626',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  cardBody: {flex: 1, padding: 14},
  cardHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6},
  sportBadge: {
    color: '#D32F2F',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  date: {color: '#888', fontSize: 12},
  teams: {color: '#fff', fontSize: 15, fontWeight: '700', marginBottom: 4},
  meta: {color: '#aaa', fontSize: 12, marginBottom: 4},
  winner: {color: '#4caf50', fontSize: 12, fontWeight: '600'},
  deleteBtn: {
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderLeftWidth: 1,
    borderLeftColor: '#262626',
  },
  deleteText: {color: '#ff6b6b', fontSize: 13, fontWeight: '700'},
});
