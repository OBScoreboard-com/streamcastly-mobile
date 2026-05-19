import React, {useState, useEffect, useCallback, useMemo} from 'react';
import {
  View,
  ScrollView,
  Alert,
  Platform,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {saveStreamKey, loadStreamKey} from '../../utils/secureStorage';
import {measureUploadBps, classifyBandwidth} from './bandwidthCheck';
import {PLATFORMS, getPlatform} from './platforms';
import {TEMPLATES, DEFAULT_TEMPLATE_ID} from '../../components/scoreboards';
import ScoreboardPreview from '../../components/ScoreboardPreview';
import {getPreferences} from '../../utils/preferences';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  TextField,
  SectionLabel,
  HelperText,
  Chip,
  ChipRow,
  Button,
  Card,
} from '../../components/ui';
import styles from './StreamSetupScreen.styles';

const handleStorageKey = platformId => `channel-handle:${platformId}`;

const BITRATE_OPTIONS = [
  {label: '1 Mbps', value: 1000000},
  {label: '2.5 Mbps', value: 2500000},
  {label: '4 Mbps', value: 4000000},
  {label: '6 Mbps', value: 6000000},
];

const RESOLUTION_OPTIONS = [
  {label: '720p', width: 1280, height: 720},
  {label: '1080p', width: 1920, height: 1080},
];

const SPORT_OPTIONS = ['padel'];

export default function StreamSetupScreen({route, navigation}) {
  const {palette: t} = useTheme();
  const {width, height} = useWindowDimensions();
  const isLandscape = width > height;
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
  // Simulcast — additional RTMP URLs to fan out to (up to 2). Each adds its
  // own encoder thread on iOS; on Android only the primary is used today.
  const [simulcastUrl1, setSimulcastUrl1] = useState('');
  const [simulcastUrl2, setSimulcastUrl2] = useState('');

  // Apply saved user defaults from Settings on first mount. Only fields that
  // weren't explicitly prefilled by a template are overridden — a template
  // selection always wins over the global default.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const prefs = await getPreferences();
      if (cancelled) return;
      if (!prefill?.streamPlatform) setPlatformId(prefs.defaultPlatform);
      if (!prefill?.videoWidth) {
        const r = RESOLUTION_OPTIONS.find(o => o.label === prefs.defaultResolution);
        if (r) setResolution(r);
      }
      if (prefill?.videoBitrate == null) setBitrate(prefs.defaultBitrate);
      if (prefill?.goldenPoint == null) setGoldenPoint(prefs.defaultGoldenPoint);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const platform = useMemo(() => getPlatform(platformId), [platformId]);
  const supportsWatchUrl = !!platform.buildWatchUrl?.('placeholder');

  useEffect(() => {
    let cancelled = false;
    if (!platform.persistKey) {
      setInputValue('');
      return;
    }
    loadStreamKey(platformId)
      .then(saved => { if (!cancelled) setInputValue(saved || ''); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [platformId, platform.persistKey]);

  // Load saved channel handle for the current platform (if it supports one).
  useEffect(() => {
    let cancelled = false;
    if (!supportsWatchUrl) {
      setChannelHandle('');
      return;
    }
    AsyncStorage.getItem(handleStorageKey(platformId))
      .then(saved => { if (!cancelled) setChannelHandle(saved || ''); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [platformId, supportsWatchUrl]);

  // Navigates to the Stream screen after persisting any input and building
  // the final RTMP / watch URLs. Extracted so the bandwidth-check confirm
  // dialog can call back into it after the user accepts the warning.
  const proceedToStream = useCallback(async () => {
    const value = inputValue.trim();
    if (platform.persistKey) {
      try { await saveStreamKey(platformId, value); } catch {}
    }

    const trimmedHandle = channelHandle.trim();
    if (supportsWatchUrl && trimmedHandle) {
      try { await AsyncStorage.setItem(handleStorageKey(platformId), trimmedHandle); } catch {}
    }

    const rtmpUrl = platform.buildUrl(value);
    const watchUrl = supportsWatchUrl ? platform.buildWatchUrl(trimmedHandle) : null;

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
    platform, platformId, inputValue, channelHandle, supportsWatchUrl,
    bitrate, resolution, teamA, teamB, sport, templateId, goldenPoint, setsToWin,
    prefill, navigation, simulcastUrl1, simulcastUrl2,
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
        {text: 'Cancel', style: 'cancel'},
        {text: 'Go Live Anyway', style: 'destructive', onPress: () => proceedToStream()},
      ]);
      return;
    }

    proceedToStream();
  }, [inputValue, platform, bitrate, proceedToStream]);

  // Responsive preview width — in portrait the fixed 360 used to overflow on
  // ~390px-wide phones once 16px scroll padding + 16px card padding were
  // subtracted. Cap to that available width; landscape keeps the bigger size.
  // Width math: window - 2*scrollPadding(16) - 2*cardPadding(16) = w - 64.
  const previewWidth = isLandscape ? 360 : Math.max(240, Math.min(360, width - 64));

  return (
    <Screen>
      <ScreenHeader
        title="Livestream Remote Control"
        onBack={() => navigation.goBack()}
      />
      <View style={isLandscape ? styles.bodyRow : styles.bodyColumn}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">

        {/* Destination — where the stream goes. */}
        <Card style={styles.cardGroup}>
          <View>
            <SectionLabel>STREAMING PLATFORM</SectionLabel>
            <ChipRow>
              {PLATFORMS.map(p => (
                <Chip
                  key={p.id}
                  label={p.label}
                  active={platformId === p.id}
                  activeColor={p.color}
                  onPress={() => setPlatformId(p.id)}
                />
              ))}
            </ChipRow>
          </View>

          <View>
            <SectionLabel>{platform.inputLabel}</SectionLabel>
            <TextField
              placeholder={platform.inputPlaceholder}
              secureTextEntry={platform.inputMode === 'streamKey'}
              value={inputValue}
              onChangeText={setInputValue}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {supportsWatchUrl && (
            <View>
              <SectionLabel>{platform.handleLabel} (OPTIONAL)</SectionLabel>
              <TextField
                placeholder={platform.handlePlaceholder}
                value={channelHandle}
                onChangeText={setChannelHandle}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          )}
        </Card>

        {/* Match — who's playing and how it looks on the overlay. */}
        <Card style={styles.cardGroup}>
          <View style={styles.teamsRow}>
            <View style={styles.halfCol}>
              <SectionLabel>TEAM A</SectionLabel>
              <TextField
                placeholder="Team A name"
                value={teamA}
                onChangeText={setTeamA}
              />
            </View>
            <View style={styles.halfCol}>
              <SectionLabel>TEAM B</SectionLabel>
              <TextField
                placeholder="Team B name"
                value={teamB}
                onChangeText={setTeamB}
              />
            </View>
          </View>

          <View>
            <SectionLabel>SCOREBOARD SKIN</SectionLabel>
            <View style={styles.skinPreviewWrap}>
              <ScoreboardPreview
                scoreboardId={templateId}
                teamA={teamA}
                teamB={teamB}
                width={previewWidth}
              />
            </View>
            <ChipRow style={styles.skinChips}>
              {TEMPLATES.map(tpl => (
                <Chip
                  key={tpl.id}
                  label={tpl.name}
                  active={templateId === tpl.id}
                  activeColor={tpl.accent}
                  onPress={() => setTemplateId(tpl.id)}
                />
              ))}
            </ChipRow>
          </View>

          <View>
            <SectionLabel>SPORT</SectionLabel>
            <ChipRow>
              {SPORT_OPTIONS.map(s => (
                <Chip
                  key={s}
                  label={s.charAt(0).toUpperCase() + s.slice(1)}
                  active={sport === s}
                  onPress={() => setSport(s)}
                />
              ))}
            </ChipRow>
          </View>

          {sport === 'padel' && (
            <View>
              <SectionLabel>GOLDEN POINT</SectionLabel>
              <ChipRow>
                <Chip
                  label="Off (Advantage)"
                  active={!goldenPoint}
                  onPress={() => setGoldenPoint(false)}
                />
                <Chip
                  label="On (Sudden Death)"
                  active={goldenPoint}
                  onPress={() => setGoldenPoint(true)}
                />
              </ChipRow>
            </View>
          )}
        </Card>

        {/* Quality — resolution, bitrate, simulcast fan-out. */}
        <Card style={styles.cardGroup}>
          <View>
            <SectionLabel>RESOLUTION</SectionLabel>
            <ChipRow>
              {RESOLUTION_OPTIONS.map(r => (
                <Chip
                  key={r.label}
                  label={r.label}
                  active={resolution.label === r.label}
                  onPress={() => setResolution(r)}
                />
              ))}
            </ChipRow>
          </View>

          <View>
            <SectionLabel>TARGET BITRATE</SectionLabel>
            <ChipRow>
              {BITRATE_OPTIONS.map(b => (
                <Chip
                  key={b.value}
                  label={b.label}
                  active={bitrate === b.value}
                  onPress={() => setBitrate(b.value)}
                />
              ))}
            </ChipRow>
          </View>

          {/* Simulcast — optional extra RTMP destinations. Each one runs its
              own encoder on iOS, so total CPU scales linearly. We cap at 2 here
              (3 destinations total). Android currently uses the primary only. */}
          <View>
            <SectionLabel>SIMULCAST (OPTIONAL)</SectionLabel>
            <HelperText>
              Add up to 2 extra RTMP URLs. Each one increases CPU and upload load.
              {Platform.OS === 'android' ? ' (iOS only for now)' : ''}
            </HelperText>
            <TextField
              placeholder="rtmp://… (extra destination 1)"
              value={simulcastUrl1}
              onChangeText={setSimulcastUrl1}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TextField
              style={styles.field}
              placeholder="rtmp://… (extra destination 2)"
              value={simulcastUrl2}
              onChangeText={setSimulcastUrl2}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        </Card>
      </ScrollView>

      {/* Go Live action — sidebar in landscape, sticky footer in portrait */}
      <View
        style={[
          isLandscape ? styles.footerLandscape : styles.footerPortrait,
          isLandscape
            ? {borderLeftColor: t.border}
            : {borderTopColor: t.border, backgroundColor: t.bg},
        ]}>
        <Button
          variant="primary"
          size="lg"
          loading={checkingBandwidth}
          onPress={handleGoLive}
          style={styles.goLiveBtn}>
          {checkingBandwidth ? 'CHECKING NETWORK…' : 'GO LIVE'}
        </Button>
      </View>
      </View>
    </Screen>
  );
}
