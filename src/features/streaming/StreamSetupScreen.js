import React, {useState, useEffect, useCallback, useMemo} from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {saveStreamKey, loadStreamKey} from '../../utils/secureStorage';
import {PLATFORMS, getPlatform} from './platforms';
import {getSport} from './scoring';
import PlatformPicker from './PlatformPicker';
import StreamConfigSheet from './StreamConfigSheet';
import TeamPicker from '../teams/TeamPicker';
import {PlatformGlyph} from './platformIcons';
import {connectYouTube, createYouTubeBroadcast} from './youtubeLive';
import {
  connectTwitch,
  disconnectTwitch,
  getTwitchStreamKey,
  setTwitchChannel,
  twitchIngestUrl,
  watchUrlForTwitch,
} from './twitchLive';
import {getConnection} from './connections';
import {assembleCustomUrl, saveCustomRtmp, loadCustomRtmp} from './customRtmp';
import {DEFAULT_OVERLAY_POSITION} from './overlayPosition';
import {
  ORIENTATION,
  ORIENTATION_META,
  orientationOf,
  videoDimensions,
} from './orientation';
import {getPreferences} from '../../utils/preferences';
import {
  BITRATE_OPTIONS,
  RESOLUTION_OPTIONS,
  FPS_OPTIONS,
  QUALITY_OPTIONS,
} from './qualityOptions';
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
  ListRow,
  OptionPickerSheet,
  ResolutionIcon,
  QualityIcon,
  BitrateIcon,
  FrameRateIcon,
  dialog,
} from '../../components/ui';
import styles from './StreamSetupScreen.styles';

const handleStorageKey = platformId => `channel-handle:${platformId}`;

// Show only the last 4 chars of a secret in the summary row.
function maskValue(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  return s.length <= 4 ? '••••' : `••••${s.slice(-4)}`;
}

export default function StreamSetupScreen({route, navigation}) {
  const {palette: t} = useTheme();
  const {width, height} = useWindowDimensions();
  const isLandscape = width > height;
  const prefill = route?.params?.prefill;
  // Common (non-sport) streams reuse this screen only for destination + quality;
  // team/scoring fields are hidden and the flow skips the scoreboard picker.
  const streamType = route?.params?.streamType || prefill?.streamType || 'sports';
  const isCommon = streamType === 'common';
  const commonConfig = route?.params?.commonConfig || prefill?.commonConfig || null;
  const [platformId, setPlatformId] = useState(prefill?.streamPlatform || 'youtube');
  const [inputValue, setInputValue] = useState('');
  // Pre-populate the channel handle from the template (if provided); the
  // platform-scoped AsyncStorage load below will override this once it
  // resolves, but only when a saved handle exists for that platform.
  const [channelHandle, setChannelHandle] = useState(prefill?.streamHandle ?? '');
  const [bitrate, setBitrate] = useState(prefill?.videoBitrate ?? 2500000);
  const [fps, setFps] = useState(prefill?.videoFps ?? 30);
  const [adaptive, setAdaptive] = useState(prefill?.adaptive ?? true);
  // Which Stream Quality picker sheet is open: 'resolution'|'quality'|'bitrate'|'fps'|null
  const [qualityPicker, setQualityPicker] = useState(null);
  // Resolution is matched on the LONG edge, not on (width, height): a saved
  // portrait stream is 720x1280, which would match no option and silently
  // reset a 1080p stream to 720p every time setup reopened.
  const [resolution, setResolution] = useState(() => {
    if (prefill?.videoWidth && prefill?.videoHeight) {
      const long = Math.max(prefill.videoWidth, prefill.videoHeight);
      const match = RESOLUTION_OPTIONS.find(r => Math.max(r.width, r.height) === long);
      if (match) return match;
    }
    return RESOLUTION_OPTIONS[0];
  });
  const [orientation, setOrientation] = useState(() =>
    prefill?.videoWidth && prefill?.videoHeight
      ? orientationOf(prefill.videoWidth, prefill.videoHeight)
      : ORIENTATION.LANDSCAPE,
  );
  const [teamA, setTeamA] = useState(prefill?.teamA ?? '');
  const [teamB, setTeamB] = useState(prefill?.teamB ?? '');
  const [teamALogoUrl, setTeamALogoUrl] = useState(prefill?.teamALogoUrl ?? null);
  const [teamBLogoUrl, setTeamBLogoUrl] = useState(prefill?.teamBLogoUrl ?? null);
  // Which team's picker is open ('A' | 'B' | null).
  const [teamPicker, setTeamPicker] = useState(null);
  // Sport chosen on the StreamType screen (or carried by a sport template);
  // flows through to the preview, the match record, and the live screen.
  const sport = route?.params?.sport || prefill?.sport || 'padel';
  // Came from a Stream Detail hub: teams, overlays, and scoring were all
  // configured there (scoringConfig always wins over the flat goldenPoint
  // param on the live screen), so this screen must not re-ask for them —
  // it shows a read-only match summary instead. Quick-start streams (via
  // StreamType, no template) still edit teams + golden point here.
  const fromHub = !!prefill?.sourceTemplateId;
  // Golden point only exists in tennis-style scoring (padel, tennis).
  const isTennisStyle = !!getSport(sport).hasPointsPill;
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

  // Restore the saved Custom RTMP destination (added here or in Stream
  // Destinations / onboarding) so the parts don't have to be re-typed.
  useEffect(() => {
    let cancelled = false;
    loadCustomRtmp()
      .then(parts => {
        if (cancelled || !parts) return;
        setCustomUrl(u => u || parts.url || '');
        setCustomKey(k => k || parts.key || '');
        setCustomName(n => n || parts.name || '');
        setCustomUser(u => u || parts.user || '');
        setCustomPass(p => p || parts.pass || '');
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // The per-destination config bottom sheet.
  const [sheetOpen, setSheetOpen] = useState(false);

  // OAuth "Connect" sessions keyed by platform id ({youtube, twitch}); each is
  // {title, login?, avatarUrl?}. Generalised so YouTube and Twitch share one
  // path. In-flight flags: `connecting` (auth round-trip), `resolvingDest`
  // (creating the broadcast / fetching the stream key at NEXT).
  const [connections, setConnections] = useState({});
  const [connecting, setConnecting] = useState(false);
  const [resolvingDest, setResolvingDest] = useState(false);

  // Restore persisted OAuth connections (Twitch, YouTube) so "Connected"
  // survives restarts.
  useEffect(() => {
    let cancelled = false;
    ['twitch', 'youtube'].forEach(pid => {
      getConnection(pid)
        .then(c => {
          if (!cancelled && c?.user) {
            setConnections(prev => ({
              ...prev,
              [pid]: {title: c.user.displayName, login: c.user.login, avatarUrl: c.user.avatarUrl},
            }));
          }
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
  // Preview screen. The actual `Go Live` action (and its bandwidth probe)
  // happens there; overlays are managed live on the Stream screen.
  // Connect the current platform's OAuth account (YouTube or Twitch).
  // Declared BEFORE handleNext, which offers it as the "Reconnect" action
  // when a dead YouTube session is detected at go-live.
  const handleConnect = useCallback(async () => {
    setConnecting(true);
    try {
      if (platform.oauth === 'youtube') {
        const {channel} = await connectYouTube();
        setConnections(c => ({...c, youtube: {title: channel.title, avatarUrl: channel.avatarUrl}}));
      } else if (platform.oauth === 'twitch') {
        const {user} = await connectTwitch();
        setConnections(c => ({
          ...c,
          twitch: {title: user.displayName, login: user.login, avatarUrl: user.avatarUrl},
        }));
      }
    } catch (e) {
      dialog.alert(
        `${platform.label} connect failed`,
        e?.message || 'Could not connect your account.',
      );
    } finally {
      setConnecting(false);
    }
  }, [platform]);

  const handleNext = useCallback(async () => {
    let rtmpUrl;
    let watchUrl = null;

    const oauthConn = platform.oauth ? connections[platformId] : null;

    if (oauthConn) {
      // Connected via OAuth — resolve the ingest through the platform's API so
      // the user never pastes a key. YouTube creates a broadcast; Twitch reads
      // the channel's stream key (and optionally sets the title).
      setResolvingDest(true);
      try {
        const title = `${teamA.trim() || 'Team A'} vs ${teamB.trim() || 'Team B'}`;
        if (platform.oauth === 'youtube') {
          const res = await createYouTubeBroadcast({
            title,
            privacy: 'public',
            height: resolution.height,
            fps,
          });
          rtmpUrl = res.rtmpUrl;
          watchUrl = res.watchUrl;
        } else if (platform.oauth === 'twitch') {
          await setTwitchChannel({title});
          const key = await getTwitchStreamKey();
          rtmpUrl = await twitchIngestUrl(key);
          watchUrl = watchUrlForTwitch(oauthConn.login);
        }
      } catch (e) {
        setResolvingDest(false);
        // A dead YouTube session (refresh token revoked/expired) has already
        // been cleared by youtubeLive — offer the reconnect right here
        // instead of a dead-end OK.
        if (e?.code === 'YT_RECONNECT') {
          dialog.alert(`${platform.label} error`, e.message, [
            {text: 'Cancel', style: 'cancel'},
            {text: 'Reconnect', onPress: () => handleConnect()},
          ]);
        } else {
          dialog.alert(`${platform.label} error`, e?.message || 'Could not prepare the broadcast.');
        }
        return;
      }
      setResolvingDest(false);
    } else {
      const value =
        platform.inputMode === 'urlPlusKey'
          ? assembleCustomUrl(customUrl, customKey, customUser, customPass)
          : inputValue.trim();
      if (!value) {
        dialog.alert('Missing input', platform.missingMessage);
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

    const payload = {
      rtmpUrl,
      watchUrl,
      streamConfig: {
        // Transposed for portrait. These dimensions ARE the orientation — every
        // downstream consumer (nav lock, overlay canvas, both encoders) derives
        // it from them rather than reading a second, desynchronisable flag.
        ...videoDimensions(resolution, orientation),
        fps,
        bitrate,
        adaptive,
        audioSampleRate: 44100,
        audioBitrate: 128000,
        secondaryUrls,
      },
      teamA: teamA.trim() || 'TEAM A',
      teamB: teamB.trim() || 'TEAM B',
      sport,
      streamType,
      platform: platformId,
      goldenPoint,
      setsToWin,
      sourceTemplateId: prefill?.sourceTemplateId ?? null,
      teamALogoUrl: teamALogoUrl ?? null,
      teamBLogoUrl: teamBLogoUrl ?? null,
      teamAColor: prefill?.teamAColor ?? null,
      teamBColor: prefill?.teamBColor ?? null,
      // Player flags/seeds + sponsor logos carried from the sport template.
      flagA: prefill?.flagA ?? null,
      flagB: prefill?.flagB ?? null,
      seedA: prefill?.seedA ?? null,
      seedB: prefill?.seedB ?? null,
      sponsors: prefill?.sponsorLogos ?? [],
      // Scoreboard for the legacy single-overlay path. The dedicated "Pick
      // Overlay" step was removed (overlays are managed live on StreamScreen),
      // so resolve the board here: the source template's choice, else the
      // sport default.
      scoreboardId: prefill?.scoreboardId ?? getSport(sport).defaultScoreboardId,
      initialOverlayPosition: prefill?.overlayPosition ?? null,
      // Overlay STACK + sport-driven scoring (streams redesign). Flows through
      // StreamPreview to StreamScreen, which composites the whole stack as one
      // full-frame overlay when present.
      overlays: prefill?.overlays ?? null,
      scoringConfig: prefill?.scoringConfig ?? null,
    };

    // The "Place your scoreboard" preview step (StreamPreview) is temporarily
    // disabled — go straight to the live screen, applying the same param mapping
    // the preview did (scoreboardId → templateId, default overlay position).
    // Re-enable by restoring the StreamPreview navigate below + its <Stack.Screen>.
    // navigation.navigate('StreamPreview', isCommon ? {...payload, commonConfig} : payload);
    // NB: no `fromPreview` flag — we enter the live screen cold (the camera was
    // not started by a preview step), so StreamScreen shows its startup loader
    // while it brings the camera up.
    const streamParams = {
      ...payload,
      templateId: payload.scoreboardId,
      overlayPosition: payload.initialOverlayPosition || DEFAULT_OVERLAY_POSITION,
      ...(isCommon ? {commonConfig} : {}),
    };
    navigation.navigate('Stream', streamParams);
  }, [
    platform, platformId, inputValue, channelHandle, supportsWatchUrl,
    customUrl, customKey, customUser, customPass, connections,
    bitrate, resolution, orientation, fps, adaptive, teamA, teamB, teamALogoUrl, teamBLogoUrl,
    sport, goldenPoint, setsToWin, isCommon, streamType, commonConfig,
    prefill, navigation, simulcastUrl1, simulcastUrl2, handleConnect,
  ]);

  const handleDisconnect = useCallback(async () => {
    if (platform.oauth === 'twitch') {
      try { await disconnectTwitch(); } catch {}
    }
    setConnections(c => ({...c, [platformId]: null}));
  }, [platform, platformId]);

  // ── Destination config (bottom sheet) ────────────────────────────────────
  const isUrlPlusKey = platform.inputMode === 'urlPlusKey';
  const oauthConnection = platform.oauth ? connections[platformId] : null;
  const oauthConnected = !!oauthConnection;
  const configured =
    oauthConnected || (isUrlPlusKey ? !!customUrl.trim() : !!inputValue.trim());

  const summaryText = oauthConnected
    ? `Connected · ${oauthConnection.title}`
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
        // Persist so Stream Destinations / Go Live see the same destination.
        saveCustomRtmp({
          url: draft.value,
          key: draft.key,
          name: draft.name,
          user: draft.user,
          pass: draft.pass,
        }).catch(() => {});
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
        subtitle={
          fromHub || isCommon
            ? 'Destination and quality.'
            : 'Destination, match, and quality.'
        }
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
                {oauthConnection?.avatarUrl ? (
                  <Image
                    source={{uri: oauthConnection.avatarUrl}}
                    style={styles.destAvatar}
                  />
                ) : (
                  <PlatformGlyph id={platformId} size={24} accent={t.accent} />
                )}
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

        {/* Match — sports streams only. From the Stream Detail hub everything
            match-related was configured there, so show a read-only summary
            (no duplicated, conflicting controls). Quick-start streams still
            set teams + golden point here. */}
        {!isCommon && (
        <Reveal delay={70}>
        <Card style={styles.cardGroup}>
          {fromHub ? (
            <View>
              <SectionLabel>MATCH</SectionLabel>
              <Text style={[styles.matchSummary, {color: t.text}]} numberOfLines={1}>
                {(teamA.trim() || 'Team A')} vs {(teamB.trim() || 'Team B')}
              </Text>
              <HelperText>
                Teams, overlays, and scoring are managed on the stream page —
                go back to change them.
              </HelperText>
            </View>
          ) : (
            <>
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

              {/* Golden point is tennis-style only — rally sports (badminton,
                  pickleball, table tennis) run on their engine defaults. */}
              {isTennisStyle ? (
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
              ) : null}
            </>
          )}
        </Card>
        </Reveal>
        )}

        {/* Quality — resolution, bitrate, simulcast fan-out. */}
        <Reveal delay={140}>
        <Card style={styles.cardGroup}>
          <View>
            <SectionLabel>STREAM QUALITY</SectionLabel>

            {/* Orientation leads the section: it decides the shape of every
                frame, so choosing it after resolution/bitrate would be reading
                the settings in the wrong order. Shown as two tappable frames
                rather than a picker sheet — the choice IS a shape, and a shape
                is quicker to recognise than the words "16:9" and "9:16". */}
            <SectionLabel tone="sub">ORIENTATION</SectionLabel>
            <View style={styles.orientRow}>
              {[ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT].map(o => {
                const meta = ORIENTATION_META[o];
                const on = orientation === o;
                return (
                  <TouchableOpacity
                    key={o}
                    activeOpacity={0.85}
                    onPress={() => setOrientation(o)}
                    accessibilityRole="radio"
                    accessibilityState={{selected: on}}
                    accessibilityLabel={`${meta.label} — ${meta.ratio}`}
                    style={[
                      styles.orientCard,
                      {
                        backgroundColor: on ? t.glowSoft : t.surfaceMuted,
                        borderColor: on ? t.accent : t.border,
                      },
                    ]}>
                    <View
                      style={[
                        styles.orientGlyph,
                        o === ORIENTATION.PORTRAIT ? styles.orientGlyphTall : styles.orientGlyphWide,
                        {borderColor: on ? t.accent : t.textSubtle},
                      ]}
                    />
                    <Text style={[styles.orientLabel, {color: on ? t.accent : t.text}]}>
                      {meta.label}
                    </Text>
                    <Text style={[styles.orientRatio, {color: t.textSubtle}]}>{meta.ratio}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <HelperText>{ORIENTATION_META[orientation].blurb}</HelperText>

            <ListRow
              icon={<ResolutionIcon size={19} color={t.accent} />}
              label="Resolution"
              value={`${resolution.label} · ${
                videoDimensions(resolution, orientation).width
              }×${videoDimensions(resolution, orientation).height}`}
              onPress={() => setQualityPicker('resolution')}
            />
            <ListRow
              icon={<QualityIcon size={19} color={t.accent} />}
              label="Video quality"
              value={adaptive ? 'Adaptive' : 'Constant'}
              onPress={() => setQualityPicker('quality')}
            />
            <ListRow
              icon={<BitrateIcon size={19} color={t.accent} />}
              label="Bitrate"
              value={`${adaptive ? 'Max ' : ''}${(bitrate / 1000000).toFixed(bitrate % 1000000 ? 1 : 0)} Mbps`}
              onPress={() => setQualityPicker('bitrate')}
            />
            <ListRow
              icon={<FrameRateIcon size={19} color={t.accent} />}
              label="Frame rate"
              value={`${fps} fps`}
              onPress={() => setQualityPicker('fps')}
            />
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
                placeholder="Label (e.g. Backup)"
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
                placeholder="Label (e.g. Restream)"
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
          Hands off to the live screen: the camera starts there, and the
          actual broadcast begins with its GO LIVE button. */}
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
          label="CONTINUE TO CAMERA"
          onPress={handleNext}
          loading={resolvingDest}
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
        connection={oauthConnection}
        connecting={connecting}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
      />

      <OptionPickerSheet
        visible={qualityPicker === 'resolution'}
        title="Resolution"
        options={RESOLUTION_OPTIONS.map(r => ({label: r.label, value: r.label}))}
        selectedValue={resolution.label}
        onSelect={label => {
          const r = RESOLUTION_OPTIONS.find(o => o.label === label);
          if (r) setResolution(r);
          setQualityPicker(null);
        }}
        onClose={() => setQualityPicker(null)}
      />
      <OptionPickerSheet
        visible={qualityPicker === 'quality'}
        title="Video quality"
        options={QUALITY_OPTIONS}
        selectedValue={adaptive}
        onSelect={v => {
          setAdaptive(v);
          setQualityPicker(null);
        }}
        onClose={() => setQualityPicker(null)}
      />
      <OptionPickerSheet
        visible={qualityPicker === 'bitrate'}
        title="Bitrate"
        options={BITRATE_OPTIONS.map(b => ({label: b.label, value: b.value}))}
        selectedValue={bitrate}
        onSelect={v => {
          setBitrate(v);
          setQualityPicker(null);
        }}
        onClose={() => setQualityPicker(null)}
      />
      <OptionPickerSheet
        visible={qualityPicker === 'fps'}
        title="Frame rate"
        options={FPS_OPTIONS}
        selectedValue={fps}
        onSelect={v => {
          setFps(v);
          setQualityPicker(null);
        }}
        onClose={() => setQualityPicker(null)}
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
