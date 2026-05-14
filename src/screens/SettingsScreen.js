import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  TextInput,
  Modal,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAuth} from '../auth/AuthContext';
import {PLATFORMS} from '../modules/platforms';
import {loadStreamKey, saveStreamKey, deleteStreamKey} from '../utils/secureStorage';
import {
  getPreferences,
  setPreference,
  PREF_KEYS,
  PREF_DEFAULTS,
} from '../utils/preferences';
import pkg from '../../package.json';

const RESOLUTION_OPTIONS = [
  {label: '720p'},
  {label: '1080p'},
];

const BITRATE_OPTIONS = [
  {label: '1 Mbps', value: 1000000},
  {label: '2.5 Mbps', value: 2500000},
  {label: '4 Mbps', value: 4000000},
  {label: '6 Mbps', value: 6000000},
];

const SETS_OPTIONS = [1, 2, 3];

// Only platforms whose stream key we actually persist in Keychain.
const KEY_PLATFORMS = PLATFORMS.filter(p => p.persistKey);

function maskKey(k) {
  if (!k) return null;
  const tail = k.slice(-4);
  return `••••${tail}`;
}

export default function SettingsScreen({navigation}) {
  const {user, signOut} = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  // ── Stream key state ────────────────────────────────────────────────────
  const [keyStatus, setKeyStatus] = useState({}); // { youtube: '...mask...', twitch: null }
  const [editing, setEditing] = useState(null);   // platform id being edited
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

  useEffect(() => {
    refreshKeys();
  }, [refreshKeys]);

  const openEditor = (platformId) => {
    setEditing(platformId);
    setEditValue('');
  };

  const closeEditor = () => {
    setEditing(null);
    setEditValue('');
  };

  const handleSaveKey = useCallback(async () => {
    if (!editing) return;
    const trimmed = editValue.trim();
    if (!trimmed) {
      Alert.alert('Empty key', 'Paste a key before saving.');
      return;
    }
    try {
      await saveStreamKey(editing, trimmed);
      await refreshKeys();
      closeEditor();
    } catch (e) {
      Alert.alert('Save failed', e?.message || 'Could not save key.');
    }
  }, [editing, editValue, refreshKeys]);

  const handleClearKey = useCallback(
    (platformId, label) => {
      Alert.alert(
        'Clear stream key',
        `Remove the saved ${label} stream key from this device?`,
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Clear',
            style: 'destructive',
            onPress: async () => {
              try {
                await deleteStreamKey(platformId);
                await refreshKeys();
              } catch (e) {
                Alert.alert('Failed', e?.message || 'Could not clear key.');
              }
            },
          },
        ],
      );
    },
    [refreshKeys],
  );

  // ── Preferences state ───────────────────────────────────────────────────
  const [prefs, setPrefs] = useState(PREF_DEFAULTS);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getPreferences().then(p => {
      if (!cancelled) {
        setPrefs(p);
        setPrefsLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const updatePref = useCallback(async (key, value, prefKey) => {
    setPrefs(prev => ({...prev, [key]: value}));
    try {
      await setPreference(prefKey, value);
    } catch (e) {
      Alert.alert('Save failed', e?.message || 'Could not save preference.');
    }
  }, []);

  // ── Sign out ────────────────────────────────────────────────────────────
  const handleSignOut = () => {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await signOut();
          } catch (e) {
            Alert.alert('Error', e?.message || 'Sign-out failed.');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <View
      style={[
        styles.root,
        {paddingLeft: insets.left + 16, paddingRight: insets.right + 16},
      ]}>
      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* ── Account ───────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ACCOUNT</Text>
          <Text style={styles.email} numberOfLines={1}>
            {user?.email || user?.user_metadata?.full_name || user?.id || '—'}
          </Text>
          {user?.user_metadata?.full_name && user?.email ? (
            <Text style={styles.subtle}>{user.user_metadata.full_name}</Text>
          ) : null}
          <TouchableOpacity
            style={[styles.signOutBtn, busy && styles.btnDisabled]}
            onPress={handleSignOut}
            disabled={busy}>
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.signOutText}>SIGN OUT</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* ── Stream keys ───────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>STREAM KEYS</Text>
          <Text style={styles.helperText}>
            Stored in the device Keychain — never leaves this device.
          </Text>
          {KEY_PLATFORMS.map(p => {
            const mask = keyStatus[p.id];
            return (
              <View key={p.id} style={styles.keyRow}>
                <View style={{flex: 1}}>
                  <Text style={styles.keyPlatform}>{p.label}</Text>
                  <Text style={styles.keyValue}>{mask || 'Not set'}</Text>
                </View>
                <TouchableOpacity
                  style={styles.smallBtn}
                  onPress={() => openEditor(p.id)}>
                  <Text style={styles.smallBtnText}>
                    {mask ? 'Replace' : 'Add'}
                  </Text>
                </TouchableOpacity>
                {mask ? (
                  <TouchableOpacity
                    style={[styles.smallBtn, styles.smallBtnDanger]}
                    onPress={() => handleClearKey(p.id, p.label)}>
                    <Text style={[styles.smallBtnText, {color: '#ff6b6b'}]}>
                      Clear
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* ── Preferences ───────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>DEFAULTS</Text>
          <Text style={styles.helperText}>
            Used when you start a stream without a template.
          </Text>

          {!prefsLoaded ? (
            <ActivityIndicator color="#D32F2F" style={{marginVertical: 12}} />
          ) : (
            <>
              <Text style={styles.subLabel}>Default platform</Text>
              <View style={styles.chipRow}>
                {PLATFORMS.map(p => {
                  const active = prefs.defaultPlatform === p.id;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[
                        styles.chip,
                        active && {backgroundColor: p.color, borderColor: p.color},
                      ]}
                      onPress={() =>
                        updatePref('defaultPlatform', p.id, PREF_KEYS.defaultPlatform)
                      }>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.subLabel}>Default resolution</Text>
              <View style={styles.chipRow}>
                {RESOLUTION_OPTIONS.map(r => {
                  const active = prefs.defaultResolution === r.label;
                  return (
                    <TouchableOpacity
                      key={r.label}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() =>
                        updatePref(
                          'defaultResolution',
                          r.label,
                          PREF_KEYS.defaultResolution,
                        )
                      }>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {r.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.subLabel}>Default bitrate</Text>
              <View style={styles.chipRow}>
                {BITRATE_OPTIONS.map(b => {
                  const active = prefs.defaultBitrate === b.value;
                  return (
                    <TouchableOpacity
                      key={b.value}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() =>
                        updatePref(
                          'defaultBitrate',
                          b.value,
                          PREF_KEYS.defaultBitrate,
                        )
                      }>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {b.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.subLabel}>Default scoring</Text>
              <View style={styles.chipRow}>
                <TouchableOpacity
                  style={[styles.chip, !prefs.defaultGoldenPoint && styles.chipActive]}
                  onPress={() =>
                    updatePref(
                      'defaultGoldenPoint',
                      false,
                      PREF_KEYS.defaultGoldenPoint,
                    )
                  }>
                  <Text
                    style={[
                      styles.chipText,
                      !prefs.defaultGoldenPoint && styles.chipTextActive,
                    ]}>
                    Advantage
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.chip, prefs.defaultGoldenPoint && styles.chipActive]}
                  onPress={() =>
                    updatePref(
                      'defaultGoldenPoint',
                      true,
                      PREF_KEYS.defaultGoldenPoint,
                    )
                  }>
                  <Text
                    style={[
                      styles.chipText,
                      prefs.defaultGoldenPoint && styles.chipTextActive,
                    ]}>
                    Golden Point
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.subLabel}>Default best-of</Text>
              <View style={styles.chipRow}>
                {SETS_OPTIONS.map(n => {
                  const active = prefs.defaultSetsToWin === n;
                  return (
                    <TouchableOpacity
                      key={n}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() =>
                        updatePref(
                          'defaultSetsToWin',
                          n,
                          PREF_KEYS.defaultSetsToWin,
                        )
                      }>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        Best of {n * 2 - 1}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}
        </View>

        {/* ── About ─────────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ABOUT</Text>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutKey}>App</Text>
            <Text style={styles.aboutValue}>{pkg.name}</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutKey}>Version</Text>
            <Text style={styles.aboutValue}>{pkg.version}</Text>
          </View>
        </View>
      </ScrollView>

      {/* ── Key editor modal ────────────────────────────────────────── */}
      <Modal
        visible={!!editing}
        transparent
        animationType="fade"
        // The app is landscape-locked in Info.plist (mask 0x18). Without this
        // prop RN Modal asks for portrait (0x2) and UIKit panics on present.
        supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}
        onRequestClose={closeEditor}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editing
                ? `${PLATFORMS.find(p => p.id === editing)?.label} stream key`
                : ''}
            </Text>
            <TextInput
              style={styles.modalInput}
              value={editValue}
              onChangeText={setEditValue}
              placeholder="Paste stream key"
              placeholderTextColor="#666"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtn} onPress={closeEditor}>
                <Text style={styles.modalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnPrimary]}
                onPress={handleSaveKey}>
                <Text style={[styles.modalBtnText, {color: '#fff'}]}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0A0A0A', paddingTop: 16},
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  backBtn: {width: 80},
  backText: {color: '#bbb', fontSize: 14, fontWeight: '600'},
  title: {color: '#fff', fontSize: 18, fontWeight: '800', flex: 1, textAlign: 'center'},
  scroll: {paddingBottom: 40, paddingHorizontal: 4},
  section: {
    marginTop: 12,
    marginHorizontal: 8,
    backgroundColor: '#161616',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#262626',
  },
  sectionLabel: {
    color: '#777',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 10,
  },
  helperText: {color: '#666', fontSize: 11, marginBottom: 10, lineHeight: 16},
  subLabel: {
    color: '#888',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginTop: 14,
    marginBottom: 6,
  },
  email: {color: '#fff', fontSize: 15, fontWeight: '600'},
  subtle: {color: '#888', fontSize: 12, marginTop: 4},
  signOutBtn: {
    marginTop: 16,
    backgroundColor: '#D32F2F',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  signOutText: {color: '#fff', fontWeight: '800', letterSpacing: 2, fontSize: 13},
  btnDisabled: {opacity: 0.5},

  keyRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8},
  keyPlatform: {color: '#fff', fontSize: 14, fontWeight: '700'},
  keyValue: {color: '#888', fontSize: 12, marginTop: 2},
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
    backgroundColor: '#1A1A1A',
  },
  smallBtnDanger: {borderColor: '#3a1f1f'},
  smallBtnText: {color: '#ddd', fontSize: 12, fontWeight: '700'},

  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
    backgroundColor: '#111',
  },
  chipActive: {backgroundColor: '#1565C0', borderColor: '#1565C0'},
  chipText: {color: '#aaa', fontSize: 13, fontWeight: '600'},
  chipTextActive: {color: '#fff'},

  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  aboutKey: {color: '#888', fontSize: 13},
  aboutValue: {color: '#fff', fontSize: 13, fontWeight: '600'},

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#161616',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
    padding: 18,
  },
  modalTitle: {color: '#fff', fontSize: 15, fontWeight: '700', marginBottom: 12},
  modalInput: {
    backgroundColor: '#0A0A0A',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 14,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 14,
  },
  modalBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
  },
  modalBtnPrimary: {backgroundColor: '#D32F2F', borderColor: '#D32F2F'},
  modalBtnText: {color: '#ddd', fontSize: 13, fontWeight: '700'},
});
