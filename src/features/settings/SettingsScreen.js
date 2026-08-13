import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAuth} from '../auth/AuthContext';
import {useSubscription} from '../billing/SubscriptionContext';
import {isBillingConfigured, planLabel} from '../billing/config';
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
  HistoryIcon,
  ResolutionIcon,
  BitrateIcon,
  TrophyIcon,
  LayersIcon,
  TrashIcon,
  dialog,
} from '../../components/ui';
import pkg from '../../../package.json';
import appJson from '../../../app.json';

// User-facing product name (matches CFBundleDisplayName / strings.xml) — the
// package slug ("padelscoreboard") is a build identifier, not a brand.
const appDisplayName = appJson.displayName;
import styles from './SettingsScreen.styles';
import useTabBarSpace from '../../navigation/useTabBarSpace';
import FrostedPanel from '../../components/ui/FrostedPanel';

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
  // Room at the end of the list so the last row clears the floating tab bar.
  const tabBarSpace = useTabBarSpace();
  const {user, signOut, deleteAccount} = useAuth();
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

  // ── Delete account ──────────────────────────────────────────────────
  const [deleteOpen, setDeleteOpen] = useState(false);
  const handleDeleteAccount = useCallback(async () => {
    try {
      await deleteAccount();
      // The auth listener swaps the navigator back to Login; the sheet unmounts
      // with this screen, so there's nothing else to clean up here.
    } catch (e) {
      setDeleteOpen(false);
      dialog.alert(
        'Delete failed',
        e?.message ||
          'Could not delete your account. Check your connection and try again, or contact support.',
      );
    }
  }, [deleteAccount]);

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
        contentContainerStyle={[styles.scroll, {paddingBottom: tabBarSpace}]}
        showsVerticalScrollIndicator={false}>
        {/* ── Profile ────────────────────────────────────────────── */}
        <Reveal delay={0}>
          <ProfileHeader user={user} t={t} />
        </Reveal>

        {/* ── Subscription — hidden unless billing is CONFIGURED, not merely
            enabled. Without a usable key for this platform the paywall can only
            render its "billing isn't connected, add the API keys in
            config.js" notice, which is developer copy and must never reach a
            real user. Applies to Android today (no goog_ key) and to any
            release build shipped before APPLE_PROD_KEY is filled in. ────── */}
        {isBillingConfigured() ? (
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
          {/* Moved off the tab bar to make room for the centre GO LIVE action.
              History is something you consult after a match, not one of the
              four places you live in. */}
          <ListRow
            icon={<HistoryIcon size={19} color={t.accent} />}
            value="Match History"
            onPress={() => navigation.navigate('MatchHistory')}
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

        {/* ── Danger zone ────────────────────────────────────────── */}
        <Reveal delay={340}>
          <Card style={[styles.dangerCard, {borderColor: t.danger}]}>
            <SectionLabel>DANGER ZONE</SectionLabel>
            <HelperText>
              Deleting your account permanently removes your streams, teams, media and match
              history. This can't be undone.
            </HelperText>
            <Button
              variant="danger"
              size="md"
              label="Delete account"
              onPress={() => setDeleteOpen(true)}
              style={styles.deleteBtn}
            />
          </Card>
        </Reveal>
        <Text style={[styles.versionFooter, {color: t.textFaint}]}>
          {appDisplayName} · Version {pkg.version}
        </Text>
      </ScrollView>

      <DeleteAccountSheet
        visible={deleteOpen}
        email={user?.email}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteAccount}
      />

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
          <FrostedPanel
            style={[
              styles.modalCard,
              {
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
          </FrostedPanel>
        </View>
      </Modal>
    </Screen>
  );
}

// Type-to-confirm deletion sheet. Account deletion is irreversible, so the
// confirm button stays disabled until the user types DELETE — a deliberate
// speed bump, not a decorative one.
const CONFIRM_WORD = 'DELETE';

function DeleteAccountSheet({visible, email, onClose, onConfirm}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setText('');
      setBusy(false);
    }
  }, [visible]);

  const armed = text.trim().toUpperCase() === CONFIRM_WORD;

  const run = async () => {
    if (!armed || busy) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={busy ? undefined : onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.sheetFill}>
        <Pressable
          style={[StyleSheet.absoluteFill, {backgroundColor: t.overlay}]}
          onPress={busy ? undefined : onClose}
          accessibilityLabel="Dismiss"
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          pointerEvents="box-none"
          style={styles.sheetKav}>
          <FrostedPanel
            style={[
              styles.sheetPanel,
              {
                borderColor: t.hairline,
                paddingBottom: insets.bottom + 16,
              },
            ]}>
            <View style={[styles.sheetGrabber, {backgroundColor: t.border}]} />

            <View style={[styles.deleteIcon, {backgroundColor: t.surfaceMuted, borderColor: t.danger}]}>
              <TrashIcon size={24} color={t.danger} />
            </View>
            <Text style={[styles.deleteTitle, {color: t.text}]}>Delete your account?</Text>
            <Text style={[styles.deleteBody, {color: t.textMuted}]}>
              This permanently deletes {email ? email : 'your account'} and everything in it:
            </Text>

            <View style={styles.deleteList}>
              {['All your streams and overlays', 'Your teams and crests', 'Uploaded media', 'Match history'].map(
                line => (
                  <View key={line} style={styles.deleteListRow}>
                    <View style={[styles.deleteBullet, {backgroundColor: t.danger}]} />
                    <Text style={[styles.deleteListText, {color: t.textMuted}]}>{line}</Text>
                  </View>
                ),
              )}
            </View>

            <Text style={[styles.deleteWarn, {color: t.textSubtle}]}>
              This cannot be undone. If you have a paid subscription, cancel it in your app store
              first — deleting the account here does not stop store billing.
            </Text>

            <SectionLabel tone="sub">{`Type ${CONFIRM_WORD} to confirm`}</SectionLabel>
            <TextField
              value={text}
              onChangeText={setText}
              placeholder={CONFIRM_WORD}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!busy}
            />

            <Button
              variant="primary"
              size="lg"
              color={t.danger}
              label="Delete my account"
              onPress={run}
              disabled={!armed}
              loading={busy}
              style={styles.deleteConfirmBtn}
            />
            <Button
              variant="ghost"
              size="md"
              label="Cancel"
              onPress={onClose}
              disabled={busy}
              style={styles.deleteCancelBtn}
            />
          </FrostedPanel>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
