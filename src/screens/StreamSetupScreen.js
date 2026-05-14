import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveStreamKey, loadStreamKey } from '../utils/secureStorage';
import { measureUploadBps, classifyBandwidth } from '../utils/bandwidthCheck';
import { PLATFORMS, getPlatform } from '../modules/platforms';
import { TEMPLATES, DEFAULT_TEMPLATE_ID } from '../components/scoreboards';
import ScoreboardPreview from '../components/ScoreboardPreview';
import { getPreferences } from '../utils/preferences';

const handleStorageKey = platformId => `channel-handle:${platformId}`;

const BITRATE_OPTIONS = [
  { label: '1 Mbps', value: 1000000 },
  { label: '2.5 Mbps', value: 2500000 },
  { label: '4 Mbps', value: 4000000 },
  { label: '6 Mbps', value: 6000000 },
];

const RESOLUTION_OPTIONS = [
  { label: '720p', width: 1280, height: 720 },
  { label: '1080p', width: 1920, height: 1080 },
];

export default function StreamSetupScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const initialTemplateId = route?.params?.templateId || DEFAULT_TEMPLATE_ID;
  const prefill = route?.params?.prefill;
  const [templateId, setTemplateId] = useState(initialTemplateId);
  const [platformId, setPlatformId] = useState(prefill?.streamPlatform || 'youtube');
  const [inputValue, setInputValue] = useState('');
  // Pre-populate the channel handle from the template (if provided); the
  // platform-scoped AsyncStorage load below will override this once it
  // resolves, but only when a saved handle exists for that platform.
  const [channelHandle, setChannelHandle] = useState(prefill?.streamHandle ?? '');
  const [bitrate, setBitrate] = useState(prefill?.videoBitrate ?? 2500000);
  const [resolution, setResolution] = useState(() => {
    if (prefill?.videoWidth && prefill?.videoHeight) {
      const match = RESOLUTION_OPTIONS.find(
        r => r.width === prefill.videoWidth && r.height === prefill.videoHeight,
      );
      if (match) return match;
    }
    return RESOLUTION_OPTIONS[0];
  });
  const [teamA, setTeamA] = useState(prefill?.teamA ?? '');
  const [teamB, setTeamB] = useState(prefill?.teamB ?? '');
  const [sport, setSport] = useState('padel');
  const [goldenPoint, setGoldenPoint] = useState(!!prefill?.goldenPoint);
  const [setsToWin] = useState(prefill?.setsToWin ?? 2);
  const [checkingBandwidth, setCheckingBandwidth] = useState(false);

  // Apply saved user defaults from Settings on first mount. Only fields that
  // weren't explicitly prefilled by a template are overridden — a template
  // selection always wins over the global default.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const prefs = await getPreferences();
      if (cancelled) return;
      if (!prefill?.streamPlatform) {
        setPlatformId(prefs.defaultPlatform);
      }
      if (!prefill?.videoWidth) {
        const r = RESOLUTION_OPTIONS.find(o => o.label === prefs.defaultResolution);
        if (r) setResolution(r);
      }
      if (prefill?.videoBitrate == null) {
        setBitrate(prefs.defaultBitrate);
      }
      if (prefill?.goldenPoint == null) {
        setGoldenPoint(prefs.defaultGoldenPoint);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Simulcast — additional RTMP URLs to fan out to (up to 2). Each adds its
  // own encoder thread on iOS; on Android only the primary is used today.
  const [simulcastUrl1, setSimulcastUrl1] = useState('');
  const [simulcastUrl2, setSimulcastUrl2] = useState('');

  const platform = useMemo(() => getPlatform(platformId), [platformId]);
  const supportsWatchUrl = !!platform.buildWatchUrl?.('placeholder');

  useEffect(() => {
    let cancelled = false;
    if (!platform.persistKey) {
      setInputValue('');
      return;
    }
    loadStreamKey(platformId)
      .then(saved => {
        if (!cancelled) setInputValue(saved || '');
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [platformId, platform.persistKey]);

  // Load saved channel handle for the current platform (if it supports one).
  useEffect(() => {
    let cancelled = false;
    if (!supportsWatchUrl) {
      setChannelHandle('');
      return;
    }
    AsyncStorage.getItem(handleStorageKey(platformId))
      .then(saved => {
        if (!cancelled) setChannelHandle(saved || '');
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [platformId, supportsWatchUrl]);

  // Navigates to the Stream screen after persisting any input and building
  // the final RTMP / watch URLs. Extracted so the bandwidth-check confirm
  // dialog can call back into it after the user accepts the warning.
  const proceedToStream = useCallback(async () => {
    const value = inputValue.trim();
    if (platform.persistKey) {
      try {
        await saveStreamKey(platformId, value);
      } catch { }
    }

    const trimmedHandle = channelHandle.trim();
    if (supportsWatchUrl && trimmedHandle) {
      try {
        await AsyncStorage.setItem(handleStorageKey(platformId), trimmedHandle);
      } catch { }
    }

    const rtmpUrl = platform.buildUrl(value);
    const watchUrl = supportsWatchUrl
      ? platform.buildWatchUrl(trimmedHandle)
      : null;

    // Collect any non-empty simulcast URLs; rejected silently if empty.
    const secondaryUrls = [simulcastUrl1.trim(), simulcastUrl2.trim()].filter(
      u => u.startsWith('rtmp://') || u.startsWith('rtmps://'),
    );

    navigation.navigate('Stream', {
      rtmpUrl,
      watchUrl,
      streamConfig: {
        width: resolution.width,
        height: resolution.height,
        fps: 30,
        bitrate,
        audioSampleRate: 44100,
        audioBitrate: 128000,
        secondaryUrls,
      },
      teamA: teamA.trim() || 'TEAM A',
      teamB: teamB.trim() || 'TEAM B',
      sport,
      platform: platformId,
      templateId,
      goldenPoint,
      setsToWin,
      sourceTemplateId: prefill?.sourceTemplateId ?? null,
      teamALogoUrl: prefill?.teamALogoUrl ?? null,
      teamBLogoUrl: prefill?.teamBLogoUrl ?? null,
      teamAColor: prefill?.teamAColor ?? null,
      teamBColor: prefill?.teamBColor ?? null,
    });
  }, [
    platform,
    platformId,
    inputValue,
    channelHandle,
    supportsWatchUrl,
    bitrate,
    resolution,
    teamA,
    teamB,
    sport,
    templateId,
    goldenPoint,
    setsToWin,
    prefill,
    navigation,
  ]);

  const handleGoLive = useCallback(async () => {
    const value = inputValue.trim();
    if (!value) {
      Alert.alert('Missing input', platform.missingMessage);
      return;
    }

    // Pre-flight bandwidth probe. Skipped if it can't complete (no network,
    // captive portal, blocked DNS) — better to let the user attempt than
    // false-block them on a flaky probe.
    setCheckingBandwidth(true);
    let measuredBps;
    try {
      measuredBps = await measureUploadBps();
    } finally {
      setCheckingBandwidth(false);
    }
    const verdict = classifyBandwidth(measuredBps, bitrate);

    if (verdict === 'low' || verdict === 'borderline') {
      const measuredMbps = (measuredBps / 1_000_000).toFixed(1);
      const targetMbps = (bitrate / 1_000_000).toFixed(1);
      const msg =
        verdict === 'low'
          ? `Your upload speed (${measuredMbps} Mbps) is below the stream target (${targetMbps} Mbps). The stream is likely to stutter or disconnect. Consider lowering the bitrate or moving closer to your router.`
          : `Your upload speed (${measuredMbps} Mbps) is close to the stream target (${targetMbps} Mbps). The stream may stutter under load. We recommend at least 1.5× headroom.`;
      Alert.alert('Bandwidth Warning', msg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go Live Anyway', style: 'destructive', onPress: () => proceedToStream() },
      ]);
      return;
    }

    proceedToStream();
  }, [inputValue, platform, bitrate, proceedToStream]);

  return (
    <View style={[styles.root, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">

        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Livestream Remote Control</Text>
          <View style={styles.backBtn} />
        </View>

        {/* Platform */}
        <Text style={styles.sectionLabel}>STREAMING PLATFORM</Text>
        <View style={styles.platformRow}>
          {PLATFORMS.map(p => (
            <TouchableOpacity
              key={p.id}
              style={[
                styles.platformBtn,
                platformId === p.id && {
                  backgroundColor: p.color,
                  borderColor: p.color,
                },
              ]}
              onPress={() => setPlatformId(p.id)}>
              <Text
                style={[
                  styles.platformLabel,
                  platformId === p.id && styles.platformLabelActive,
                ]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Destination input — stream key OR full RTMP URL, driven by platform config */}
        <Text style={styles.sectionLabel}>{platform.inputLabel}</Text>
        <TextInput
          style={styles.input}
          placeholder={platform.inputPlaceholder}
          placeholderTextColor="#666"
          secureTextEntry={platform.inputMode === 'streamKey'}
          value={inputValue}
          onChangeText={setInputValue}
          autoCapitalize="none"
          autoCorrect={false}
        />

        {/* Channel handle — optional, only for platforms with a stable watch URL.
            Lets us surface a "Share watch URL" button on the live screen. */}
        {supportsWatchUrl && (
          <>
            <Text style={styles.sectionLabel}>{platform.handleLabel} (OPTIONAL)</Text>
            <TextInput
              style={styles.input}
              placeholder={platform.handlePlaceholder}
              placeholderTextColor="#666"
              value={channelHandle}
              onChangeText={setChannelHandle}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </>
        )}

        {/* Teams & Sport */}
        <View style={styles.row}>
          <View style={styles.halfCol}>
            <Text style={styles.sectionLabel}>TEAM A</Text>
            <TextInput
              style={styles.input}
              placeholder="Team A name"
              placeholderTextColor="#666"
              value={teamA}
              onChangeText={setTeamA}
            />
          </View>
          <View style={styles.halfCol}>
            <Text style={styles.sectionLabel}>TEAM B</Text>
            <TextInput
              style={styles.input}
              placeholder="Team B name"
              placeholderTextColor="#666"
              value={teamB}
              onChangeText={setTeamB}
            />
          </View>
        </View>

        {/* Scoreboard skin — picker + live preview using the entered team names */}
        <Text style={styles.sectionLabel}>SCOREBOARD SKIN</Text>
        <ScoreboardPreview
          scoreboardId={templateId}
          teamA={teamA}
          teamB={teamB}
          width={360}
          style={styles.skinPreview}
        />
        <View style={styles.platformRow}>
          {TEMPLATES.map(t => (
            <TouchableOpacity
              key={t.id}
              style={[
                styles.platformBtn,
                templateId === t.id && {
                  backgroundColor: t.accent,
                  borderColor: t.accent,
                },
              ]}
              onPress={() => setTemplateId(t.id)}>
              <Text
                style={[
                  styles.platformLabel,
                  templateId === t.id && styles.platformLabelActive,
                ]}>
                {t.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Sport */}
        <Text style={styles.sectionLabel}>SPORT</Text>
        <View style={styles.platformRow}>
          {['padel'].map(s => (
            <TouchableOpacity
              key={s}
              style={[styles.platformBtn, sport === s && styles.sportBtnActive]}
              onPress={() => setSport(s)}>
              <Text
                style={[
                  styles.platformLabel,
                  sport === s && styles.platformLabelActive,
                ]}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Golden Point — padel-specific scoring rule. Only relevant for padel. */}
        {sport === 'padel' && (
          <>
            <Text style={styles.sectionLabel}>GOLDEN POINT</Text>
            <View style={styles.platformRow}>
              <TouchableOpacity
                style={[
                  styles.platformBtn,
                  !goldenPoint && styles.sportBtnActive,
                ]}
                onPress={() => setGoldenPoint(false)}>
                <Text
                  style={[
                    styles.platformLabel,
                    !goldenPoint && styles.platformLabelActive,
                  ]}>
                  Off (Advantage)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.platformBtn,
                  goldenPoint && styles.sportBtnActive,
                ]}
                onPress={() => setGoldenPoint(true)}>
                <Text
                  style={[
                    styles.platformLabel,
                    goldenPoint && styles.platformLabelActive,
                  ]}>
                  On (Sudden Death)
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* Resolution */}
        <Text style={styles.sectionLabel}>RESOLUTION</Text>
        <View style={styles.platformRow}>
          {RESOLUTION_OPTIONS.map(r => (
            <TouchableOpacity
              key={r.label}
              style={[
                styles.platformBtn,
                resolution.label === r.label && styles.sportBtnActive,
              ]}
              onPress={() => setResolution(r)}>
              <Text
                style={[
                  styles.platformLabel,
                  resolution.label === r.label && styles.platformLabelActive,
                ]}>
                {r.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Simulcast — optional extra RTMP destinations. Each one runs its
            own encoder on iOS, so total CPU scales linearly. We cap at 2 here
            (3 destinations total). Android currently uses the primary only. */}
        <Text style={styles.sectionLabel}>SIMULCAST (OPTIONAL)</Text>
        <Text style={styles.helperText}>
          Add up to 2 extra RTMP URLs. Each one increases CPU and upload load.
          {Platform.OS === 'android' ? ' (iOS only for now)' : ''}
        </Text>
        <TextInput
          style={styles.input}
          placeholder="rtmp://… (extra destination 1)"
          placeholderTextColor="#666"
          value={simulcastUrl1}
          onChangeText={setSimulcastUrl1}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TextInput
          style={styles.input}
          placeholder="rtmp://… (extra destination 2)"
          placeholderTextColor="#666"
          value={simulcastUrl2}
          onChangeText={setSimulcastUrl2}
          autoCapitalize="none"
          autoCorrect={false}
        />

        {/* Bitrate */}
        <Text style={styles.sectionLabel}>TARGET BITRATE</Text>
        <View style={styles.platformRow}>
          {BITRATE_OPTIONS.map(b => (
            <TouchableOpacity
              key={b.value}
              style={[
                styles.platformBtn,
                bitrate === b.value && styles.sportBtnActive,
              ]}
              onPress={() => setBitrate(b.value)}>
              <Text
                style={[
                  styles.platformLabel,
                  bitrate === b.value && styles.platformLabelActive,
                ]}>
                {b.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Go Live Button */}
      <View style={[styles.footer, { paddingRight: insets.right + 16 }]}>
        <TouchableOpacity
          style={[styles.goLiveBtn, checkingBandwidth && styles.goLiveBtnDisabled]}
          onPress={handleGoLive}
          disabled={checkingBandwidth}>
          <Text style={styles.goLiveText}>
            {checkingBandwidth ? 'CHECKING NETWORK…' : 'GO LIVE'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A0A',
    flexDirection: 'row',
  },
  scroll: { flex: 1 },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  backBtn: { width: 80 },
  backText: { color: '#bbb', fontSize: 14, fontWeight: '600' },
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    flex: 1,
    textAlign: 'center',
  },
  sectionLabel: {
    color: '#888',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 8,
    marginTop: 16,
  },
  helperText: {
    color: '#666',
    fontSize: 11,
    marginBottom: 8,
    lineHeight: 16,
  },
  platformRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  platformBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
    backgroundColor: '#111',
  },
  platformLabel: {
    color: '#aaa',
    fontSize: 13,
    fontWeight: '600',
  },
  platformLabelActive: { color: '#fff' },
  sportBtnActive: {
    backgroundColor: '#1565C0',
    borderColor: '#1565C0',
  },
  input: {
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  halfCol: { flex: 1 },
  skinPreview: { marginBottom: 10 },
  footer: {
    justifyContent: 'center',
    padding: 16,
    borderLeftWidth: 1,
    borderLeftColor: '#1a1a1a',
  },
  goLiveBtn: {
    backgroundColor: '#D32F2F',
    borderRadius: 10,
    paddingHorizontal: 32,
    paddingVertical: 16,
    alignItems: 'center',
  },
  goLiveBtnDisabled: {
    backgroundColor: '#555',
  },
  goLiveText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 2,
  },
});
