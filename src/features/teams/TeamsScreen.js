import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {listTeams, deleteTeam, subscribeTeams} from './data';
import {useSubscription} from '../billing/SubscriptionContext';
import {limitFor, planLabel} from '../billing/config';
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
  dialog,
} from '../../components/ui';
import styles from './TeamsScreen.styles';

export default function TeamsScreen({navigation}) {
  // Room at the end of the list so the last row clears the floating tab bar.
  // PUSHED, not tabbed: there is no floating pill under this screen any more,
  // so the list only owes the safe area. Reserving the bar's footprint here
  // left a dead band the height of a tab bar below the last row.
  const bottomSpace = Math.max(useSafeAreaInsets().bottom, 16) + 12;
  const {palette: t} = useTheme();
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      setTeams(await listTeams());
    } catch (e) {
      dialog.alert('Load failed', e?.message || 'Could not load teams.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => subscribeTeams(setTeams), []);

  const handleDelete = useCallback(team => {
    dialog.alert('Delete team', `Delete "${team.name}"?`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTeam(team.id);
            setTeams(prev => prev.filter(x => x.id !== team.id));
          } catch (e) {
            dialog.alert('Delete failed', e?.message || 'Could not delete team.');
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

  const {plan} = useSubscription();
  // Plan gate for the team library — at the limit → upsell into the paywall.
  const guardCreate = useCallback(() => {
    const limit = limitFor(plan, 'teams');
    if (teams.length >= limit) {
      dialog.alert(
        'Team limit reached',
        `The ${planLabel(plan)} plan includes ${limit} teams. Upgrade to add more.`,
        [
          {text: 'Not now', style: 'cancel'},
          {text: 'View plans', onPress: () => navigation.navigate('Paywall')},
        ],
      );
      return false;
    }
    return true;
  }, [plan, teams.length, navigation]);

  const headerRight = (
    <IconButton
      icon={<PlusIcon color={t.text} />}
      accessibilityLabel="New team"
      onPress={() => guardCreate() && navigation.navigate('TeamEditor')}
    />
  );

  return (
    <Screen backdrop>
      <ScreenHeader
        align="left"
        onBack={() => navigation.goBack()}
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
          subtitle="Create a team once (name & crest) and reuse it across all your streams.">
          <Button
            size="lg"
            label="Create your first team"
            onPress={() => guardCreate() && navigation.navigate('TeamEditor')}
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
            contentContainerStyle={[styles.list, {paddingBottom: bottomSpace}]}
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
