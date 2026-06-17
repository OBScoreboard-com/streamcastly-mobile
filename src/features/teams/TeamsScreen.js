import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {listTeams, deleteTeam, subscribeTeams} from './data';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  TextField,
  EmptyState,
  Button,
  IconButton,
  Reveal,
  PlusIcon,
  TeamsIcon,
  EditIcon,
  TrashIcon,
} from '../../components/ui';
import styles from './TeamsScreen.styles';

export default function TeamsScreen({navigation}) {
  const {palette: t} = useTheme();
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      setTeams(await listTeams());
    } catch (e) {
      Alert.alert('Load failed', e?.message || 'Could not load teams.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => subscribeTeams(setTeams), []);

  const handleDelete = useCallback(team => {
    Alert.alert('Delete team', `Delete "${team.name}"?`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTeam(team.id);
            setTeams(prev => prev.filter(x => x.id !== team.id));
          } catch (e) {
            Alert.alert('Delete failed', e?.message || 'Could not delete team.');
          }
        },
      },
    ]);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      tm =>
        tm.name.toLowerCase().includes(q) ||
        tm.nickname.toLowerCase().includes(q),
    );
  }, [teams, query]);

  const headerRight = (
    <IconButton
      icon={<PlusIcon color={t.text} />}
      accessibilityLabel="New team"
      onPress={() => navigation.navigate('TeamEditor')}
    />
  );

  return (
    <Screen backdrop tabBar>
      <ScreenHeader
        align="left"
        title="Your Teams"
        subtitle="Reusable teams for your matches."
        right={headerRight}
      />

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      ) : teams.length === 0 ? (
        <EmptyState
          icon={<TeamsIcon size={40} color={t.accent} strokeWidth={1.75} />}
          title="No teams yet"
          subtitle="Create a team once (name, crest, sport) and reuse it across templates and streams.">
          <Button
            size="lg"
            label="Create your first team"
            onPress={() => navigation.navigate('TeamEditor')}
          />
        </EmptyState>
      ) : (
        <>
          <View style={styles.searchWrap}>
            <TextField
              placeholder="Search teams"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <ScrollView
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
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
            {filtered.length === 0 ? (
              <Text style={[styles.noMatch, {color: t.textSubtle}]}>
                No teams match “{query.trim()}”.
              </Text>
            ) : (
              filtered.map((team, i) => (
                <Reveal key={team.id} delay={Math.min(i, 6) * 45}>
                  <Card padded={false} style={styles.card}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.cardBody}
                      onPress={() => navigation.navigate('TeamEditor', {teamId: team.id})}>
                      <Crest team={team} t={t} />
                      <View style={styles.info}>
                        <Text style={[styles.name, {color: t.text}]} numberOfLines={1}>
                          {team.name || 'Untitled team'}
                        </Text>
                        {team.nickname ? (
                          <Text style={[styles.nickname, {color: t.textMuted}]} numberOfLines={1}>
                            {team.nickname}
                          </Text>
                        ) : null}
                      </View>
                      <View style={[styles.sportPill, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
                        <Text style={[styles.sportText, {color: t.textSubtle}]}>
                          {(team.sport || 'padel').toUpperCase()}
                        </Text>
                      </View>
                    </TouchableOpacity>
                    <View style={[styles.actions, {borderTopColor: t.hairline}]}>
                      <TouchableOpacity
                        style={styles.actionBtn}
                        activeOpacity={0.7}
                        onPress={() => navigation.navigate('TeamEditor', {teamId: team.id})}>
                        <EditIcon size={16} color={t.textMuted} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.actionBtnDivider, {borderLeftColor: t.hairline}]}
                        activeOpacity={0.7}
                        onPress={() => handleDelete(team)}>
                        <TrashIcon size={16} color={t.danger} />
                      </TouchableOpacity>
                    </View>
                  </Card>
                </Reveal>
              ))
            )}
          </ScrollView>
        </>
      )}
    </Screen>
  );
}

// Crest thumbnail — the uploaded image, or a monogram disc in the accent tint.
function Crest({team, t}) {
  if (team.crestUrl) {
    return <Image source={{uri: team.crestUrl}} style={styles.crest} />;
  }
  const initial = (team.name || '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <View style={[styles.crest, styles.crestMono, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
      <Text style={[styles.crestInitial, {color: t.accent}]}>{initial}</Text>
    </View>
  );
}
