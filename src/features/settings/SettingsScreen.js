import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  Modal,
} from 'react-native';
import {useAuth} from '../auth/AuthContext';
import {PLATFORMS} from '../streaming/platforms';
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
  Reveal,
  LiveIcon,
  dialog,
} from '../../components/ui';
import pkg from '../../../package.json';
import styles from './SettingsScreen.styles';

const APPEARANCE_OPTIONS = [
  {value: THEME_MODES.SYSTEM, label: 'System'},
  {value: THEME_MODES.LIGHT, label: 'Light'},
  {value: THEME_MODES.DARK, label: 'Dark'},
];

const RESOLUTION_OPTIONS = [{label: '720p'}, {label: '1080p'}];

const BITRATE_OPTIONS = [
  {label: '1 Mbps', value: 1000000},
  {label: '2.5 Mbps', value: 2500000},
  {label: '4 Mbps', value: 4000000},
  {label: '6 Mbps', value: 6000000},
];

const SETS_OPTIONS = [1, 2, 3];

const KEY_PLATFORMS = PLATFORMS.filter(p => p.persistKey);

function maskKey(k) {
  if (!k) return null;
  return `••••${k.slice(-4)}`;
}

export default function SettingsScreen({navigation}) {
  const {user, signOut} = useAuth();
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
        subtitle="Appearance, account, and defaults."
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        {/* ── Appearance ─────────────────────────────────────────── */}
        <Reveal delay={0}>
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

        {/* ── Account ────────────────────────────────────────────── */}
        <Reveal delay={60}>
        <Card>
          <SectionLabel>ACCOUNT</SectionLabel>
          <Text style={[styles.email, {color: t.text}]} numberOfLines={1}>
            {user?.email || user?.user_metadata?.full_name || user?.id || '—'}
          </Text>
          {user?.user_metadata?.full_name && user?.email ? (
            <Text style={[styles.subtle, {color: t.textSubtle}]}>
              {user.user_metadata.full_name}
            </Text>
          ) : null}
          <Button
            label="SIGN OUT"
            onPress={handleSignOut}
            loading={busy}
            style={styles.signOut}
          />
        </Card>
        </Reveal>

        {/* ── Streaming ──────────────────────────────────────────── */}
        <Reveal delay={110}>
        <Card>
          <SectionLabel>STREAMING</SectionLabel>
          <ListRow
            icon={<LiveIcon size={19} color={t.accent} />}
            value="Stream Destinations"
            onPress={() => navigation.navigate('StreamDestinations')}
          />
        </Card>
        </Reveal>

        {/* ── Stream keys ────────────────────────────────────────── */}
        <Reveal delay={120}>
        <Card>
          <SectionLabel>STREAM KEYS</SectionLabel>
          <HelperText>
            Stored in the device Keychain — never leaves this device.
          </HelperText>
          {KEY_PLATFORMS.map(p => {
            const mask = keyStatus[p.id];
            return (
              <View key={p.id} style={styles.keyRow}>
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

        {/* ── Defaults ───────────────────────────────────────────── */}
        <Reveal delay={180}>
        <Card>
          <SectionLabel>DEFAULTS</SectionLabel>
          <HelperText>
            Used when you start a stream without a template.
          </HelperText>

          {!prefsLoaded ? (
            <ActivityIndicator color={t.accent} style={styles.prefsSpinner} />
          ) : (
            <>
              <SectionLabel tone="sub">Default platform</SectionLabel>
              <ChipRow>
                {PLATFORMS.map(p => (
                  <Chip
                    key={p.id}
                    label={p.label}
                    active={prefs.defaultPlatform === p.id}
                    activeColor={p.color}
                    onPress={() =>
                      updatePref('defaultPlatform', p.id, PREF_KEYS.defaultPlatform)
                    }
                  />
                ))}
              </ChipRow>

              <SectionLabel tone="sub">Default resolution</SectionLabel>
              <ChipRow>
                {RESOLUTION_OPTIONS.map(r => (
                  <Chip
                    key={r.label}
                    label={r.label}
                    active={prefs.defaultResolution === r.label}
                    onPress={() =>
                      updatePref('defaultResolution', r.label, PREF_KEYS.defaultResolution)
                    }
                  />
                ))}
              </ChipRow>

              <SectionLabel tone="sub">Default bitrate</SectionLabel>
              <ChipRow>
                {BITRATE_OPTIONS.map(b => (
                  <Chip
                    key={b.value}
                    label={b.label}
                    active={prefs.defaultBitrate === b.value}
                    onPress={() =>
                      updatePref('defaultBitrate', b.value, PREF_KEYS.defaultBitrate)
                    }
                  />
                ))}
              </ChipRow>

              <SectionLabel tone="sub">Default scoring</SectionLabel>
              <ChipRow>
                <Chip
                  label="Advantage"
                  active={!prefs.defaultGoldenPoint}
                  onPress={() =>
                    updatePref('defaultGoldenPoint', false, PREF_KEYS.defaultGoldenPoint)
                  }
                />
                <Chip
                  label="Golden Point"
                  active={prefs.defaultGoldenPoint}
                  onPress={() =>
                    updatePref('defaultGoldenPoint', true, PREF_KEYS.defaultGoldenPoint)
                  }
                />
              </ChipRow>

              <SectionLabel tone="sub">Default best-of</SectionLabel>
              <ChipRow>
                {SETS_OPTIONS.map(n => (
                  <Chip
                    key={n}
                    label={`Best of ${n * 2 - 1}`}
                    active={prefs.defaultSetsToWin === n}
                    onPress={() =>
                      updatePref('defaultSetsToWin', n, PREF_KEYS.defaultSetsToWin)
                    }
                  />
                ))}
              </ChipRow>
            </>
          )}
        </Card>
        </Reveal>

        {/* ── About ──────────────────────────────────────────────── */}
        <Reveal delay={240}>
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
      </ScrollView>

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
