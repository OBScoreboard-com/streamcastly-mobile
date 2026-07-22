import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  ActivityIndicator,
  Modal,
} from 'react-native';
import {useAuth} from '../auth/AuthContext';
import {useSubscription} from '../billing/SubscriptionContext';
import {BILLING_ENABLED, planLabel} from '../billing/config';
import {PLATFORMS} from '../streaming/platforms';
import {PlatformGlyph} from '../streaming/platformIcons';
import {loadStreamKey, saveStreamKey, deleteStreamKey} from '../../utils/secureStorage';
import {
  getPreferences,
  setPreference,
  PREF_KEYS,
  PREF_DEFAULTS,
} from '../../utils/preferences';
import {useTheme, THEME_MODES} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  Button,
  TextField,
  SectionLabel,
  HelperText,
  Chip,
  ChipRow,
  ListRow,
  OptionPickerSheet,
  Reveal,
  LiveIcon,
  ResolutionIcon,
  BitrateIcon,
  TrophyIcon,
  LayersIcon,
  dialog,
} from '../../components/ui';
import pkg from '../../../package.json';
import styles from './SettingsScreen.styles';

const APPEARANCE_OPTIONS = [
  {value: THEME_MODES.SYSTEM, label: 'System'},
  {value: THEME_MODES.LIGHT, label: 'Light'},
  {value: THEME_MODES.DARK, label: 'Dark'},
];

const PLATFORM_OPTIONS = PLATFORMS.map(p => ({label: p.label, value: p.id}));
const RESOLUTION_OPTIONS = [
  {label: '720p', value: '720p'},
  {label: '1080p', value: '1080p'},
];
const BITRATE_OPTIONS = [
  {label: '1 Mbps', value: 1000000},
  {label: '2.5 Mbps', value: 2500000},
  {label: '4 Mbps', value: 4000000},
  {label: '6 Mbps', value: 6000000},
];
const SCORING_OPTIONS = [
  {label: 'Advantage', value: false},
  {label: 'Golden Point', value: true},
];
const SETS_OPTIONS = [1, 2, 3].map(n => ({label: `Best of ${n * 2 - 1}`, value: n}));

const KEY_PLATFORMS = PLATFORMS.filter(p => p.persistKey);

function maskKey(k) {
  if (!k) return null;
  return `••••${k.slice(-4)}`;
}

function labelFor(options, value, fallback) {
  return options.find(o => o.value === value)?.label ?? fallback;
}

// Avatar + name + email banner at the top of Settings (PRISM 3301).
function ProfileHeader({user, t}) {
  const name =
    user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Your account';
  const email = user?.email || '';
  const avatar = user?.user_metadata?.avatar_url || user?.user_metadata?.picture;
  const initial = name.trim().slice(0, 1).toUpperCase() || '?';
  return (
    <Card style={styles.profileCard}>
      {avatar ? (
        <Image source={{uri: avatar}} style={styles.profileAvatar} />
      ) : (
        <View
          style={[
            styles.profileAvatar,
            styles.profileAvatarFallback,
            {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
          ]}>
          <Text style={[styles.profileInitial, {color: t.accent}]}>{initial}</Text>
        </View>
      )}
      <View style={styles.profileInfo}>
        <Text style={[styles.profileName, {color: t.text}]} numberOfLines={1}>
          {name}
        </Text>
        {email ? (
          <Text style={[styles.profileEmail, {color: t.textSubtle}]} numberOfLines={1}>
            {email}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

export default function SettingsScreen({navigation}) {
  const {user, signOut} = useAuth();
  const {plan} = useSubscription();
  const {palette: t, mode: themeMode, setMode: setThemeMode} = useTheme();
  const [busy, setBusy] = useState(false);

  // ── Stream keys ──────────────────────────────────────────────────────
  const [keyStatus, setKeyStatus] = useState({});
  const [editing, setEditing] = useState(null);
  const [editValue, setEditValue] = useState('');

  const refreshKeys = useCallback(async () => {
    const next = {};
    for (const p of KEY_PLATFORMS) {
      try {
        next[p.id] = maskKey(await loadStreamKey(p.id));
      } catch {
        next[p.id] = null;
      }
    }
    setKeyStatus(next);
  }, []);

  useEffect(() => { refreshKeys(); }, [refreshKeys]);

  const openEditor = id => { setEditing(id); setEditValue(''); };
  const closeEditor = () => { setEditing(null); setEditValue(''); };

  const handleSaveKey = useCallback(async () => {
    if (!editing) return;
    const trimmed = editValue.trim();
    if (!trimmed) {
      dialog.alert('Empty key', 'Paste a key before saving.');
      return;
    }
    try {
      await saveStreamKey(editing, trimmed);
      await refreshKeys();
      closeEditor();
    } catch (e) {
      dialog.alert('Save failed', e?.message || 'Could not save key.');
    }
  }, [editing, editValue, refreshKeys]);

  const handleClearKey = useCallback(
    (id, label) => {
      dialog.alert(
        'Clear stream key',
        `Remove the saved ${label} stream key from this device?`,
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Clear',
            style: 'destructive',
            onPress: async () => {
              try {
                await deleteStreamKey(id);
                await refreshKeys();
              } catch (e) {
                dialog.alert('Failed', e?.message || 'Could not clear key.');
              }
            },
          },
        ],
      );
    },
    [refreshKeys],
  );

  // ── Preferences ──────────────────────────────────────────────────────
  const [prefs, setPrefs] = useState(PREF_DEFAULTS);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  // Which defaults picker sheet is open.
  const [defaultPicker, setDefaultPicker] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getPreferences().then(p => {
      if (cancelled) return;
      setPrefs(p);
      setPrefsLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  const updatePref = useCallback(async (key, value, prefKey) => {
    setPrefs(prev => ({...prev, [key]: value}));
    try {
      await setPreference(prefKey, value);
    } catch (e) {
      dialog.alert('Save failed', e?.message || 'Could not save preference.');
    }
  }, []);

  // ── Sign out ────────────────────────────────────────────────────────
  const handleSignOut = () => {
    dialog.alert('Sign out', 'Are you sure you want to sign out?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try { await signOut(); }
          catch (e) { dialog.alert('Error', e?.message || 'Sign-out failed.'); }
          finally { setBusy(false); }
        },
      },
    ]);
  };

  return (
    <Screen backdrop tabBar>
      <ScreenHeader
        align="left"
        title="Settings"
        subtitle="Account, destinations, and defaults."
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        {/* ── Profile ────────────────────────────────────────────── */}
        <Reveal delay={0}>
          <ProfileHeader user={user} t={t} />
        </Reveal>

        {/* ── Subscription — hidden while billing is parked (see
            billing/config.js BILLING_ENABLED). ───────────────────── */}
        {BILLING_ENABLED ? (
          <Reveal delay={40}>
          <Card>
            <SectionLabel>SUBSCRIPTION</SectionLabel>
            <ListRow
              icon={<TrophyIcon size={19} color={t.accent} />}
              label="Current plan"
              value={planLabel(plan)}
              onPress={() => navigation.navigate('Paywall')}
            />
          </Card>
          </Reveal>
        ) : null}

        {/* ── Streaming ──────────────────────────────────────────── */}
        <Reveal delay={60}>
        <Card>
          <SectionLabel>STREAMING</SectionLabel>
          <ListRow
            icon={<LiveIcon size={19} color={t.accent} />}
            value="Stream Destinations"
            onPress={() => navigation.navigate('StreamDestinations')}
          />
        </Card>
        </Reveal>

        {/* ── Defaults ───────────────────────────────────────────── */}
        <Reveal delay={110}>
        <Card>
          <SectionLabel>DEFAULTS</SectionLabel>
          <HelperText>Used when you quick-start a stream without saved settings.</HelperText>
          {!prefsLoaded ? (
            <ActivityIndicator color={t.accent} style={styles.prefsSpinner} />
          ) : (
            <>
              <ListRow
                icon={<PlatformGlyph id={prefs.defaultPlatform} size={20} accent={t.accent} />}
                label="Platform"
                value={labelFor(PLATFORM_OPTIONS, prefs.defaultPlatform, 'YouTube')}
                onPress={() => setDefaultPicker('platform')}
              />
              <ListRow
                icon={<ResolutionIcon size={19} color={t.accent} />}
                label="Resolution"
                value={prefs.defaultResolution}
                onPress={() => setDefaultPicker('resolution')}
              />
              <ListRow
                icon={<BitrateIcon size={19} color={t.accent} />}
                label="Bitrate"
                value={labelFor(BITRATE_OPTIONS, prefs.defaultBitrate, '2.5 Mbps')}
                onPress={() => setDefaultPicker('bitrate')}
              />
              <ListRow
                icon={<TrophyIcon size={19} color={t.accent} />}
                label="Scoring"
                value={prefs.defaultGoldenPoint ? 'Golden Point' : 'Advantage'}
                onPress={() => setDefaultPicker('scoring')}
              />
              <ListRow
                icon={<LayersIcon size={19} color={t.accent} />}
                label="Match length"
                value={`Best of ${prefs.defaultSetsToWin * 2 - 1}`}
                onPress={() => setDefaultPicker('setsToWin')}
              />
            </>
          )}
        </Card>
        </Reveal>

        {/* ── Stream keys ────────────────────────────────────────── */}
        <Reveal delay={160}>
        <Card>
          <SectionLabel>STREAM KEYS</SectionLabel>
          <HelperText>
            Stored in the device Keychain — never leaves this device. Connected
            accounts (Twitch, YouTube) don't need a key.
          </HelperText>
          {KEY_PLATFORMS.map(p => {
            const mask = keyStatus[p.id];
            return (
              <View key={p.id} style={styles.keyRow}>
                <View style={styles.keyGlyph}>
                  <PlatformGlyph id={p.id} size={22} accent={t.accent} />
                </View>
                <View style={styles.keyInfo}>
                  <Text style={[styles.keyPlatform, {color: t.text}]}>{p.label}</Text>
                  <Text style={[styles.keyValue, {color: t.textSubtle}]}>
                    {mask || 'Not set'}
                  </Text>
                </View>
                <View style={styles.keyActions}>
                  <Button
                    variant="secondary"
                    size="sm"
                    label={mask ? 'Replace' : 'Add'}
                    onPress={() => openEditor(p.id)}
                  />
                  {mask ? (
                    <Button
                      variant="danger"
                      size="sm"
                      label="Clear"
                      onPress={() => handleClearKey(p.id, p.label)}
                    />
                  ) : null}
                </View>
              </View>
            );
          })}
        </Card>
        </Reveal>

        {/* ── Appearance ─────────────────────────────────────────── */}
        <Reveal delay={210}>
        <Card>
          <SectionLabel>APPEARANCE</SectionLabel>
          <HelperText>
            Stream-time screens stay dark regardless — a glowing phone makes for poor live video.
          </HelperText>
          <ChipRow>
            {APPEARANCE_OPTIONS.map(opt => (
              <Chip
                key={opt.value}
                label={opt.label}
                active={themeMode === opt.value}
                onPress={() => setThemeMode(opt.value)}
              />
            ))}
          </ChipRow>
        </Card>
        </Reveal>

        {/* ── About ──────────────────────────────────────────────── */}
        <Reveal delay={260}>
        <Card>
          <SectionLabel>ABOUT</SectionLabel>
          <View style={styles.aboutRow}>
            <Text style={[styles.aboutKey, {color: t.textSubtle}]}>App</Text>
            <Text style={[styles.aboutValue, {color: t.text}]}>{pkg.name}</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={[styles.aboutKey, {color: t.textSubtle}]}>Version</Text>
            <Text style={[styles.aboutValue, {color: t.text}]}>{pkg.version}</Text>
          </View>
        </Card>
        </Reveal>

        {/* ── Sign out ───────────────────────────────────────────── */}
        <Reveal delay={300}>
          <Button
            variant="danger"
            label="SIGN OUT"
            onPress={handleSignOut}
            loading={busy}
            style={styles.signOut}
          />
        </Reveal>
      </ScrollView>

      {/* ── Defaults pickers ──────────────────────────────────────── */}
      <OptionPickerSheet
        visible={defaultPicker === 'platform'}
        title="Default platform"
        options={PLATFORM_OPTIONS.map(o => ({
          ...o,
          icon: <PlatformGlyph id={o.value} size={20} accent={t.accent} />,
        }))}
        selectedValue={prefs.defaultPlatform}
        onSelect={v => {
          updatePref('defaultPlatform', v, PREF_KEYS.defaultPlatform);
          setDefaultPicker(null);
        }}
        onClose={() => setDefaultPicker(null)}
      />
      <OptionPickerSheet
        visible={defaultPicker === 'resolution'}
        title="Default resolution"
        options={RESOLUTION_OPTIONS}
        selectedValue={prefs.defaultResolution}
        onSelect={v => {
          updatePref('defaultResolution', v, PREF_KEYS.defaultResolution);
          setDefaultPicker(null);
        }}
        onClose={() => setDefaultPicker(null)}
      />
      <OptionPickerSheet
        visible={defaultPicker === 'bitrate'}
        title="Default bitrate"
        options={BITRATE_OPTIONS}
        selectedValue={prefs.defaultBitrate}
        onSelect={v => {
          updatePref('defaultBitrate', v, PREF_KEYS.defaultBitrate);
          setDefaultPicker(null);
        }}
        onClose={() => setDefaultPicker(null)}
      />
      <OptionPickerSheet
        visible={defaultPicker === 'scoring'}
        title="Default scoring"
        options={SCORING_OPTIONS}
        selectedValue={!!prefs.defaultGoldenPoint}
        onSelect={v => {
          updatePref('defaultGoldenPoint', v, PREF_KEYS.defaultGoldenPoint);
          setDefaultPicker(null);
        }}
        onClose={() => setDefaultPicker(null)}
      />
      <OptionPickerSheet
        visible={defaultPicker === 'setsToWin'}
        title="Match length"
        options={SETS_OPTIONS}
        selectedValue={prefs.defaultSetsToWin}
        onSelect={v => {
          updatePref('defaultSetsToWin', v, PREF_KEYS.defaultSetsToWin);
          setDefaultPicker(null);
        }}
        onClose={() => setDefaultPicker(null)}
      />

      {/* ── Key editor modal — see feedback-modal-landscape memory ──── */}
      <Modal
        visible={!!editing}
        transparent
        animationType="fade"
        supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
        onRequestClose={closeEditor}>
        <View style={[styles.modalBackdrop, {backgroundColor: t.overlay}]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: t.elevated,
                borderColor: t.hairline,
                shadowColor: t.shadow,
              },
            ]}>
            <Text style={[styles.modalTitle, {color: t.text}]}>
              {editing
                ? `${PLATFORMS.find(p => p.id === editing)?.label} stream key`
                : ''}
            </Text>
            <TextField
              style={styles.modalInput}
              value={editValue}
              onChangeText={setEditValue}
              placeholder="Paste stream key"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <View style={styles.modalActions}>
              <Button variant="ghost" size="sm" label="Cancel" onPress={closeEditor} />
              <Button size="sm" label="Save" onPress={handleSaveKey} />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
