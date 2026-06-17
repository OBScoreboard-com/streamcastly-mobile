import React, {useState, useEffect, useCallback, useMemo} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {saveStreamKey, loadStreamKey} from '../../utils/secureStorage';
import {PLATFORMS, getPlatform} from './platforms';
import PlatformPicker from './PlatformPicker';
import StreamConfigSheet from './StreamConfigSheet';
import TeamPicker from '../teams/TeamPicker';
import {PlatformGlyph} from './platformIcons';
import {connectYouTube, createYouTubeBroadcast} from './youtubeLive';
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
  Reveal,
} from '../../components/ui';
import styles from './StreamSetupScreen.styles';

const handleStorageKey = platformId => `channel-handle:${platformId}`;

// Show only the last 4 chars of a secret in the summary row.
function maskValue(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  return s.length <= 4 ? '••••' : `••••${s.slice(-4)}`;
}

// Assemble a Custom RTMP URL from its parts: optional inline auth
// (rtmp://user:pass@host…) and an optional key appended as a path segment.
function assembleCustomUrl(url, key, user, pass) {
  let out = String(url || '').trim();
  if (!out) return '';
  if (user && pass) {
    out = out.replace(
      /^(rtmps?:\/\/)/i,
      (_m, scheme) => `${scheme}${encodeURIComponent(user)}:${encodeURIComponent(pass)}@`,
    );
  }
  if (String(key || '').trim()) {
    out = `${out.replace(/\/+$/, '')}/${String(key).trim()}`;
  }
  return out;
}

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
  const prefill = route?.params?.prefill;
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
  const [teamALogoUrl, setTeamALogoUrl] = useState(prefill?.teamALogoUrl ?? null);
  const [teamBLogoUrl, setTeamBLogoUrl] = useState(prefill?.teamBLogoUrl ?? null);
  // Which team's picker is open ('A' | 'B' | null).
  const [teamPicker, setTeamPicker] = useState(null);
  const [sport, setSport] = useState('padel');
  const [goldenPoint, setGoldenPoint] = useState(!!prefill?.goldenPoint);
  const [setsToWin] = useState(prefill?.setsToWin ?? 2);
  // Simulcast — additional RTMP URLs to fan out to (up to 2). Each adds its
  // own encoder thread on iOS; on Android only the primary is used today.
  // Names are UI labels only (native receives URLs).
  const [simulcastName1, setSimulcastName1] = useState('');
  const [simulcastUrl1, setSimulcastUrl1] = useState('');
  const [simulcastName2, setSimulcastName2] = useState('');
  const [simulcastUrl2, setSimulcastUrl2] = useState('');

  // Custom RTMP destination parts (only used when platformId === 'custom').
  // Kept separate from inputValue so switching platforms doesn't clobber them.
  const [customUrl, setCustomUrl] = useState('');
  const [customKey, setCustomKey] = useState('');
  const [customName, setCustomName] = useState('');
  const [customUser, setCustomUser] = useState('');
  const [customPass, setCustomPass] = useState('');

  // The per-destination config bottom sheet.
  const [sheetOpen, setSheetOpen] = useState(false);

  // YouTube OAuth connection ({title}) + in-flight flags.
  const [ytConnection, setYtConnection] = useState(null);
  const [ytConnecting, setYtConnecting] = useState(false);
  const [creatingBroadcast, setCreatingBroadcast] = useState(false);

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

  // Persists input + builds the stream params bundle, then forwards to the
  // OverlaySelect step. The actual `Go Live` action (and its bandwidth probe)
  // happens on the Preview screen, after the user has picked an overlay and
  // anchor position.
  const handleNext = useCallback(async () => {
    let rtmpUrl;
    let watchUrl = null;

    if (platform.oauth === 'youtube' && ytConnection) {
      // Connected via OAuth — create the broadcast + stream through the API and
      // use the returned ingest. No manual key needed.
      setCreatingBroadcast(true);
      try {
        const title = `${teamA.trim() || 'Team A'} vs ${teamB.trim() || 'Team B'}`;
        const res = await createYouTubeBroadcast({
          title,
          privacy: 'public',
          height: resolution.height,
          fps: 30,
        });
        rtmpUrl = res.rtmpUrl;
        watchUrl = res.watchUrl;
      } catch (e) {
        setCreatingBroadcast(false);
        Alert.alert('YouTube error', e?.message || 'Could not create the broadcast.');
        return;
      }
      setCreatingBroadcast(false);
    } else {
      const value =
        platform.inputMode === 'urlPlusKey'
          ? assembleCustomUrl(customUrl, customKey, customUser, customPass)
          : inputValue.trim();
      if (!value) {
        Alert.alert('Missing input', platform.missingMessage);
        return;
      }

      if (platform.persistKey) {
        try { await saveStreamKey(platformId, value); } catch {}
      }

      const trimmedHandle = channelHandle.trim();
      if (supportsWatchUrl && trimmedHandle) {
        try { await AsyncStorage.setItem(handleStorageKey(platformId), trimmedHandle); } catch {}
      }

      rtmpUrl = platform.buildUrl(value);
      watchUrl = supportsWatchUrl ? platform.buildWatchUrl(trimmedHandle) : null;
    }

    // Collect any non-empty simulcast URLs; rejected silently if empty.
    const secondaryUrls = [simulcastUrl1.trim(), simulcastUrl2.trim()].filter(
      u => u.startsWith('rtmp://') || u.startsWith('rtmps://'),
    );

    navigation.navigate('OverlaySelect', {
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
      goldenPoint,
      setsToWin,
      sourceTemplateId: prefill?.sourceTemplateId ?? null,
      teamALogoUrl: teamALogoUrl ?? null,
      teamBLogoUrl: teamBLogoUrl ?? null,
      teamAColor: prefill?.teamAColor ?? null,
      teamBColor: prefill?.teamBColor ?? null,
      // Seed the next step with whatever the source template last used.
      initialScoreboardId: prefill?.scoreboardId ?? null,
      initialOverlayPosition: prefill?.overlayPosition ?? null,
    });
  }, [
    platform, platformId, inputValue, channelHandle, supportsWatchUrl,
    customUrl, customKey, customUser, customPass, ytConnection,
    bitrate, resolution, teamA, teamB, teamALogoUrl, teamBLogoUrl,
    sport, goldenPoint, setsToWin,
    prefill, navigation, simulcastUrl1, simulcastUrl2,
  ]);

  const handleConnectYouTube = useCallback(async () => {
    setYtConnecting(true);
    try {
      const {channel} = await connectYouTube();
      setYtConnection({title: channel.title});
    } catch (e) {
      Alert.alert(
        'YouTube connect failed',
        e?.message || 'Could not connect your YouTube account.',
      );
    } finally {
      setYtConnecting(false);
    }
  }, []);

  // ── Destination config (bottom sheet) ────────────────────────────────────
  const isUrlPlusKey = platform.inputMode === 'urlPlusKey';
  const ytConnected = platform.oauth === 'youtube' && !!ytConnection;
  const configured =
    ytConnected || (isUrlPlusKey ? !!customUrl.trim() : !!inputValue.trim());

  const summaryText = ytConnected
    ? `Connected · ${ytConnection.title}`
    : !configured
    ? 'Not set up — tap to add your key or URL'
    : isUrlPlusKey
    ? [
        customName || `${platform.label} URL`,
        customKey ? 'URL + key set' : 'URL set',
        customUser && customPass ? 'auth on' : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : platform.inputMode === 'streamKey'
    ? `Stream key ${maskValue(inputValue)}${
        channelHandle.trim() ? ` · @${channelHandle.trim().replace(/^@/, '')}` : ''
      }`
    : 'RTMP URL set';

  const sheetInitial = isUrlPlusKey
    ? {value: customUrl, key: customKey, name: customName, user: customUser, pass: customPass}
    : {value: inputValue, handle: channelHandle};

  const handleSheetSave = useCallback(
    draft => {
      if (platform.inputMode === 'urlPlusKey') {
        setCustomUrl(String(draft.value || '').trim());
        setCustomKey(draft.key || '');
        setCustomName(draft.name || '');
        setCustomUser(draft.user || '');
        setCustomPass(draft.pass || '');
      } else {
        const v = String(draft.value || '').trim();
        setInputValue(v);
        if (platform.persistKey && v) saveStreamKey(platformId, v).catch(() => {});
        if (supportsWatchUrl) {
          const h = String(draft.handle || '').trim();
          setChannelHandle(h);
          if (h) AsyncStorage.setItem(handleStorageKey(platformId), h).catch(() => {});
        }
      }
      setSheetOpen(false);
    },
    [platformId, platform, supportsWatchUrl],
  );

  return (
    <Screen backdrop>
      <ScreenHeader
        title="Set Up Stream"
        subtitle="Destination, match, and quality."
        onBack={() => navigation.goBack()}
      />
      <View style={isLandscape ? styles.bodyRow : styles.bodyColumn}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">

        {/* Destination — where the stream goes. */}
        <Reveal delay={0}>
        <Card style={styles.cardGroup}>
          <View>
            <SectionLabel>STREAMING PLATFORM</SectionLabel>
            <PlatformPicker
              platforms={PLATFORMS}
              selectedId={platformId}
              onSelect={setPlatformId}
            />
          </View>

          <View>
            <SectionLabel>CONNECTION</SectionLabel>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Configure ${platform.label}`}
              style={[
                styles.destRow,
                {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
              ]}>
              <View style={styles.destGlyph}>
                <PlatformGlyph id={platformId} size={24} accent={t.accent} />
              </View>
              <View style={styles.destInfo}>
                <Text style={[styles.destTitle, {color: t.text}]}>{platform.label}</Text>
                <Text
                  style={[
                    styles.destStatus,
                    {color: configured ? t.textMuted : t.textSubtle},
                  ]}
                  numberOfLines={1}>
                  {summaryText}
                </Text>
              </View>
              <View style={[styles.destAction, {borderColor: t.hairline}]}>
                <Text style={[styles.destActionText, {color: t.accent}]}>
                  {configured ? 'Edit' : 'Set up'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </Card>
        </Reveal>

        {/* Match — who's playing and how it looks on the overlay. */}
        <Reveal delay={70}>
        <Card style={styles.cardGroup}>
          <View style={styles.teamsRow}>
            <View style={styles.halfCol}>
              <SectionLabel>TEAM A</SectionLabel>
              <TextField
                placeholder="Team A name"
                value={teamA}
                onChangeText={setTeamA}
              />
              <Button
                variant="secondary"
                size="sm"
                label="Choose team"
                onPress={() => setTeamPicker('A')}
                style={styles.chooseTeamBtn}
              />
            </View>
            <View style={styles.halfCol}>
              <SectionLabel>TEAM B</SectionLabel>
              <TextField
                placeholder="Team B name"
                value={teamB}
                onChangeText={setTeamB}
              />
              <Button
                variant="secondary"
                size="sm"
                label="Choose team"
                onPress={() => setTeamPicker('B')}
                style={styles.chooseTeamBtn}
              />
            </View>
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
        </Reveal>

        {/* Quality — resolution, bitrate, simulcast fan-out. */}
        <Reveal delay={140}>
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
            <View style={styles.simBlock}>
              <TextField
                placeholder="Label (e.g. Facebook)"
                value={simulcastName1}
                onChangeText={setSimulcastName1}
              />
              <TextField
                placeholder="rtmp://… destination 1"
                value={simulcastUrl1}
                onChangeText={setSimulcastUrl1}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <View style={[styles.simBlock, styles.simBlockGap]}>
              <TextField
                placeholder="Label (e.g. Kick)"
                value={simulcastName2}
                onChangeText={setSimulcastName2}
              />
              <TextField
                placeholder="rtmp://… destination 2"
                value={simulcastUrl2}
                onChangeText={setSimulcastUrl2}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>
        </Card>
        </Reveal>
      </ScrollView>

      {/* Next action — sidebar in landscape, sticky footer in portrait.
          The overlay + position picker live on the next step, and the actual
          GO LIVE button (plus bandwidth check) is on the preview screen. */}
      <View
        style={[
          isLandscape ? styles.footerLandscape : styles.footerPortrait,
          isLandscape
            ? {borderLeftColor: t.hairline}
            : {borderTopColor: t.hairline, backgroundColor: t.bg},
        ]}>
        <Button
          variant="primary"
          size="lg"
          label="NEXT: PICK OVERLAY"
          onPress={handleNext}
          loading={creatingBroadcast}
          style={styles.goLiveBtn}
        />
      </View>
      </View>

      <StreamConfigSheet
        visible={sheetOpen}
        platform={platform}
        initial={sheetInitial}
        onCancel={() => setSheetOpen(false)}
        onSave={handleSheetSave}
        connection={platform.oauth === 'youtube' ? ytConnection : null}
        connecting={ytConnecting}
        onConnect={handleConnectYouTube}
        onDisconnect={() => setYtConnection(null)}
      />

      <TeamPicker
        visible={!!teamPicker}
        title={`Select Team ${teamPicker || ''}`}
        onClose={() => setTeamPicker(null)}
        onSelect={team => {
          if (teamPicker === 'A') {
            setTeamA(team.name);
            setTeamALogoUrl(team.crestUrl ?? null);
          } else if (teamPicker === 'B') {
            setTeamB(team.name);
            setTeamBLogoUrl(team.crestUrl ?? null);
          }
          setTeamPicker(null);
        }}
      />
    </Screen>
  );
}
