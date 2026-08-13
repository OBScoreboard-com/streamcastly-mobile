import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  Image,
  Modal,
  Pressable,
  Animated,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';
import {TextField, PlusIcon, dialog} from '../../components/ui';
import {listTeams, createTeam} from './data';
import {useSubscription} from '../billing/SubscriptionContext';
import {limitFor, planLabel} from '../billing/config';
import FrostedPanel from '../../components/ui/FrostedPanel';

// Module scope: createAnimatedComponent inside render returns a NEW component
// type each time, which remounts the subtree on every render.
const AnimatedFrostedPanel = Animated.createAnimatedComponent(FrostedPanel);

// Search / select / create-one team picker, presented as a bottom sheet.
// Returns the chosen team object via onSelect (incl. a freshly-created one).
//
//   <TeamPicker visible={open} title="Select Team A" onSelect={t => …} onClose={…} />
export default function TeamPicker({visible, title = 'Select team', sport = 'padel', onSelect, onClose}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();

  const [mounted, setMounted] = useState(visible);
  const slide = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setLoading(true);
    let cancelled = false;
    listTeams()
      .then(items => { if (!cancelled) setTeams(items); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [visible]);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.timing(fade, {toValue: 1, duration: 200, useNativeDriver: true}),
        Animated.spring(slide, {toValue: 1, useNativeDriver: true, friction: 11, tension: 90}),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(fade, {toValue: 0, duration: 170, useNativeDriver: true}),
        Animated.timing(slide, {toValue: 0, duration: 190, useNativeDriver: true}),
      ]).start(({finished}) => finished && setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      tm => tm.name.toLowerCase().includes(q) || tm.nickname.toLowerCase().includes(q),
    );
  }, [teams, query]);

  const trimmed = query.trim();
  const exactExists = teams.some(tm => tm.name.toLowerCase() === trimmed.toLowerCase());
  const showCreate = trimmed.length > 0 && !exactExists;

  const {plan} = useSubscription();
  const handleCreate = useCallback(async () => {
    if (!trimmed) return;
    const limit = limitFor(plan, 'teams');
    if (teams.length >= limit) {
      dialog.alert(
        'Team limit reached',
        `The ${planLabel(plan)} plan includes ${limit} teams. Upgrade from Settings → Subscription to add more.`,
      );
      return;
    }
    setCreating(true);
    try {
      const team = await createTeam({name: trimmed, sport});
      onSelect(team);
    } catch (e) {
      // surface minimal — keep the sheet open on failure
      setCreating(false);
      return;
    }
    setCreating(false);
  }, [trimmed, sport, plan, teams.length, onSelect]);

  if (!mounted) return null;

  const translateY = slide.interpolate({inputRange: [0, 1], outputRange: [700, 0]});

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: t.overlay, opacity: fade}]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Dismiss" />
        </Animated.View>

        <KeyboardAvoidingView
          style={styles.kav}
          pointerEvents="box-none"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <AnimatedFrostedPanel
            style={[
              styles.panel,
              {
                borderColor: t.hairline,
                shadowColor: t.shadow,
                paddingBottom: insets.bottom + 12,
                transform: [{translateY}],
              },
            ]}>
            <View style={[styles.grabber, {backgroundColor: t.border}]} />
            <Text style={[styles.title, {color: t.text}]}>{title}</Text>

            <TextField
              style={styles.search}
              placeholder="Search or type a new name"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="words"
              autoCorrect={false}
            />

            {showCreate ? (
              <TouchableOpacity
                style={[styles.createRow, {borderColor: t.hairline, backgroundColor: t.surfaceMuted}]}
                activeOpacity={0.8}
                onPress={handleCreate}
                disabled={creating}>
                <View style={[styles.createIcon, {backgroundColor: t.glowSoft}]}>
                  {creating ? (
                    <ActivityIndicator size="small" color={t.accent} />
                  ) : (
                    <PlusIcon size={18} color={t.accent} />
                  )}
                </View>
                <Text style={[styles.createText, {color: t.text}]} numberOfLines={1}>
                  Create “{trimmed}”
                </Text>
              </TouchableOpacity>
            ) : null}

            <ScrollView
              style={styles.list}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {loading ? (
                <ActivityIndicator color={t.accent} style={styles.loading} />
              ) : filtered.length === 0 && !showCreate ? (
                <Text style={[styles.empty, {color: t.textSubtle}]}>
                  {teams.length === 0
                    ? 'No teams yet — type a name above to create one.'
                    : 'No matches.'}
                </Text>
              ) : (
                filtered.map(team => (
                  <TouchableOpacity
                    key={team.id}
                    style={[styles.row, {borderColor: t.hairline}]}
                    activeOpacity={0.7}
                    onPress={() => onSelect(team)}>
                    {team.crestUrl ? (
                      <Image source={{uri: team.crestUrl}} style={styles.crest} />
                    ) : (
                      <View style={[styles.crest, styles.crestMono, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
                        <Text style={[styles.crestInitial, {color: t.accent}]}>
                          {(team.name || '?').trim().charAt(0).toUpperCase() || '?'}
                        </Text>
                      </View>
                    )}
                    <View style={styles.rowInfo}>
                      <Text style={[styles.rowName, {color: t.text}]} numberOfLines={1}>
                        {team.name}
                      </Text>
                      {team.nickname ? (
                        <Text style={[styles.rowSub, {color: t.textSubtle}]} numberOfLines={1}>
                          {team.nickname}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </AnimatedFrostedPanel>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {flex: 1},
  kav: {flex: 1, justifyContent: 'flex-end'},
  panel: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 20,
    maxHeight: '82%',
    shadowOpacity: 0.45,
    shadowRadius: 28,
    shadowOffset: {width: 0, height: -8},
    elevation: 24,
  },
  grabber: {width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14},
  title: {fontSize: 18, fontWeight: '700', letterSpacing: -0.3, marginBottom: 14},
  search: {marginBottom: 12},
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  createIcon: {width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center'},
  createText: {fontSize: 15, fontWeight: '700', flex: 1},
  list: {flexGrow: 0},
  loading: {marginVertical: 24},
  empty: {textAlign: 'center', marginVertical: 24, fontSize: 14},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: 1},
  crest: {width: 40, height: 40, borderRadius: 11, resizeMode: 'cover'},
  crestMono: {alignItems: 'center', justifyContent: 'center', borderWidth: 1},
  crestInitial: {fontSize: 16, fontWeight: '700'},
  rowInfo: {flex: 1},
  rowName: {fontSize: 15, fontWeight: '700'},
  rowSub: {fontSize: 13, marginTop: 2},
});
