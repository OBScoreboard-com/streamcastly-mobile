import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  useMemo,
} from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  TouchableOpacity,
  Pressable,
  ScrollView,
  StyleSheet,
  Share,
  Animated,
  Modal,
  ActivityIndicator,
  Linking,
  useWindowDimensions,
} from 'react-native';
import Reanimated, {
  Easing as ReEasing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import StreamingBridge from './StreamingBridge';
import { takePendingIngest } from './destination';
import { ensureStreamPermissions, showStreamPermissionAlert } from './permissions';
import { useFocusEffect } from '@react-navigation/native';
import CameraPreviewView from './CameraPreviewView';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
// tone="dark": this screen is unthemed dark by design and its sheets sit over a
// live camera feed, where a light blur material would wash the shot.
import FrostedPanel from '../../components/ui/FrostedPanel';
import StreamStatusIndicator from './StreamStatusIndicator';
import { getTemplate } from '../../components/scoreboards';
import CommonOverlayLayer from '../../components/overlays/CommonOverlayLayer';
import { COMMON_OVERLAYS } from '../../components/overlays';
import useStreaming, { STREAM_STATUS } from './useStreaming';
import useCameraGestures from './useCameraGestures';
import useMatchScore from './scoring/useMatchScore';
import { getSport, scoringOverrides } from './scoring';
import { deriveNotice, resolveNotice, manualNotices } from './scoring/notice';
import { starDeuceOrdinal } from './scoring/padel';
import { saveMatch } from '../history/data';
import { setTemplateStatus, setTemplateFlags, setTemplateTeams } from '../templates/data';
import MediaPickerSheet from '../media/MediaPickerSheet';
import { anchorStyle } from './overlayPosition';
import { ORIENTATION, orientationOf, aspectFor, screenOrientation } from './orientation';
import {
  useOverlayStack,
  useStackCapture,
  overlayStackHash,
  stackHasDynamicLayers,
  stackHasScoreboard,
  OverlayStackCanvas,
  OverlayManager,
  OverlayLibrarySheet,
} from './overlays';
import ScoringToast from './ScoringToast';
import ReconnectNotice from './ReconnectNotice';
import AudioLevelMeter from './AudioLevelMeter';
import CameraProStrip from './CameraProStrip';
import useLiveChat from './chat/useLiveChat';
import LiveChatFeed from './chat/LiveChatFeed';
import useLiveStats from './useLiveStats';
import { endYouTubeBroadcast, videoIdFromWatchUrl } from './youtubeLive';
import { deriveLensStops, formatLens } from './cameraLenses';
import { readDeviceStatus } from './preflight';
import { scorePointHaptic } from './haptics';
import {getPlaceholderCrest} from '../../assets/placeholder-crests';
import {
  BackIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  SwitchCameraIcon,
  EyeIcon,
  EyeOffIcon,
  ShareIcon,
  ResetIcon,
  PlusIcon,
  MinusIcon,
  UndoIcon,
  RedoIcon,
  MoreIcon,
  StopIcon,
  LiveIcon,
  MicIcon,
  MicOffIcon,
  FlashlightIcon,
  WifiOffIcon,
  SwapIcon,
  LayersIcon,
  EditIcon,
  RepeatIcon,
  BatteryIcon,
  MegaphoneIcon,
  HeartIcon,
  GlobeIcon,
  dialog,
} from '../../components/ui';
import ManualScoreSheet from './ManualScoreSheet';
import {PLATFORMS} from './platforms';
import {PlatformGlyph} from './platformIcons';

// Height of the bottom score HUD bar (excluding the bottom safe-area inset,
// which is added as padding at render time). Floating elements that sit above
// the bar offset themselves by HUD_H + inset.
const HUD_H = 60;
const PANEL_W = 300;
const PANEL_SLIDE = {
  duration: 420,
  easing: ReEasing.bezier(0.22, 1, 0.36, 1),
};

// How long the "Starting camera…" placeholder may stay up before we conclude
// the camera is not coming and show an actionable error instead. Generous: a
// genuine cold start plus an Android surface handshake can take several
// seconds on a slow device, and a false alarm here is worse than a slow start.
const CAMERA_START_TIMEOUT_MS = 15_000;

// How long a blur must persist before the camera is actually released. Long
// enough to absorb the blur/re-focus pair that the portrait→landscape rotation
// into this screen produces; far shorter than any real screen transition.
const TEARDOWN_GRACE_MS = 400;

export default function StreamScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const {
    rtmpUrl: routeRtmpUrl,
    watchUrl: routeWatchUrl,
    // True when GoLive navigated here IMMEDIATELY and the ingest URL is still
    // being resolved (see destination.beginIngest). The ceremony runs while
    // it completes; startStream waits on it.
    ingestPending = false,
    // Side-aware lock target from the viewfinder ('portrait' |
    // 'landscape-left' | 'landscape-right'). With Auto format this is the way
    // the phone is ALREADY held, so locking rotates nothing visible. Legacy
    // paths pass none and fall back to the frame-size derivation.
    interfaceOrientation = null,
    streamConfig,
    // Passed by every path into this screen (GoLive and StreamSetup both send
    // it); only the ended summary reads it, for a common stream that has no
    // score to lead with.
    broadcastTitle,
    teamA: routeTeamA,
    teamB: routeTeamB,
    sport,
    platform,
    templateId,
    overlayPosition = 'bottom-left',
    goldenPoint,
    setsToWin,
    sourceTemplateId,
    fromPreview,
    flagA: initialFlagA = null,
    flagB: initialFlagB = null,
    seedA = null,
    seedB = null,
    sponsors = [],
    teamAColor = null,
    teamBColor = null,
    teamALogoUrl = null,
    teamBLogoUrl = null,
    streamType,
    commonConfig = null,
    overlays = null,
    scoringConfig = null,
    // Set by the Go Live viewfinder, which already collected the destination,
    // sport and format and already took the user's GO LIVE press. Without it
    // the operator would arrive here and have to press GO LIVE a second time —
    // the exact wizard step the viewfinder exists to remove. The ceremony
    // (orientation notice + 3-2-1) still runs; only the extra press is gone.
    autoStart = false,
  } = route.params || {};
  const isCommon = streamType === 'common' || !!commonConfig;

  // Live-editable player names: seeded from the route/template, renameable
  // mid-broadcast (More actions → Edit players) so a wrong or placeholder
  // name never forces ending the stream. Every consumer — the burned-in
  // overlay (name is in the capture hash), the HUD, the saved match, the
  // share message — reads this state.
  const [teamA, setTeamA] = useState(routeTeamA);
  const [teamB, setTeamB] = useState(routeTeamB);

  // Ingest resolution (pipelined go-live). When ingestPending, the promise
  // started on the viewfinder is collected here; rtmpUrl/watchUrl flow from
  // state so every existing consumer below keeps working unchanged.
  const [ingest, setIngest] = useState({rtmpUrl: routeRtmpUrl ?? null, watchUrl: routeWatchUrl ?? null});
  const [ingestError, setIngestError] = useState(null);
  const pendingIngestRef = useRef(null);
  useEffect(() => {
    if (!ingestPending) return undefined;
    const promise = takePendingIngest();
    if (!promise) {
      // Remounted after the promise was already consumed (e.g. back and
      // forward again) — there is nothing to wait for.
      setIngestError('The broadcast was not prepared. Go back and press GO LIVE again.');
      return undefined;
    }
    pendingIngestRef.current = promise;
    let alive = true;
    promise
      .then(r => {
        if (alive) setIngest({rtmpUrl: r.rtmpUrl, watchUrl: r.watchUrl ?? null});
      })
      .catch(e => {
        if (alive) setIngestError(e?.message || 'Could not prepare the broadcast.');
      });
    return () => {
      alive = false;
    };
    // Route params are fixed for this screen's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rtmpUrl = ingest.rtmpUrl;
  const watchUrl = ingest.watchUrl;
  // Sport metadata drives every operator-facing label so the console reads
  // correctly for all five sports. Tennis-style sports (padel, tennis) count
  // points → games → sets; rally-point sports (badminton, pickleball, table
  // tennis) count points → games only, and the engine stores games-won in
  // setsA/setsB (state shape is shared across engines).
  const sportMeta = getSport(sport ?? 'padel');
  const isRally = sportMeta.currentField === 'points';
  // "PADEL · BEST OF 3" / "BADMINTON · TO 21 · BEST OF 3" — shown in the top
  // bar so the operator can confirm the ruleset at a glance.
  const sportFormatLabel = (() => {
    if (isRally) {
      const pts = scoringConfig?.pointsToWin ?? sportMeta.config.pointsToWin;
      const games = scoringConfig?.gamesToWin ?? sportMeta.config.gamesToWin;
      return `${sportMeta.label.toUpperCase()} · TO ${pts} · BEST OF ${games * 2 - 1}`;
    }
    const stw = scoringConfig?.setsToWin ?? setsToWin ?? 2;
    return `${sportMeta.label.toUpperCase()} · BEST OF ${stw * 2 - 1}`;
  })();
  // Overlay STACK path (streams redesign): when a stack is supplied we composite
  // the whole stack as one full-frame overlay (native "fill" mode) and expose
  // live Program/Preview editing, instead of the legacy single scoreboard.
  // ANY array — including an empty one — selects the overlay-stack path. An
  // empty stack is a valid starting state (quick-start opens as a clean feed
  // and the operator adds graphics live); only null/undefined means a legacy
  // route that predates stacks.
  const hasStack = Array.isArray(overlays);
  const {width: winW, height: winH} = useWindowDimensions();
  // The camera stage is narrower than the window now (the control panel takes
  // the rest), so on-screen overlays must size to the STAGE, not the window —
  // otherwise the scoreboard renders at full-screen scale and spills.
  const [stageSize, setStageSize] = useState({width: 0, height: 0});
  // Broadcast frame: the largest box of the ENCODED aspect that fits the stage,
  // centred. Fitting the preview to it means what the operator sees is exactly
  // what goes out (no hidden crop from aspect-fill). The aspect follows the
  // stream's own orientation — a 9:16 broadcast previews as a tall frame — and
  // is derived from the encoded dimensions so it can never disagree with them.
  const streamOrientation = orientationOf(streamConfig?.width, streamConfig?.height);
  const frameAspect = aspectFor(streamOrientation);
  // Captured overlay PNG: keep the LONG edge at 960 in both orientations so a
  // portrait stream doesn't get a 960x1707 texture pushed at every score change.
  const captureW = streamOrientation === ORIENTATION.PORTRAIT ? 540 : 960;
  const stageW = stageSize.width || winW;
  const frameW = stageSize.height
    ? Math.min(stageSize.width, stageSize.height * frameAspect)
    : stageW;
  const frameH = Math.round(frameW / frameAspect);
  const template = getTemplate(templateId);
  const Scoreboard = template.component;
  const scoreboardProps = template.props || {};

  // Common-stream live state: a 1 Hz tick drives countdowns / ticker cycling,
  // and per-overlay triggers toggle the "triggered" graphics (subscribe,
  // matchup) on demand. The interval itself starts below, once the overlay
  // store exists — it's skipped entirely for stacks with no time-based layers.
  const [commonTick, setCommonTick] = useState(0);
  const [commonTriggers, setCommonTriggers] = useState({});

  const {
    status, bitrate, duration, error, fatalError, thermalThrottle,
    reconnectAttempt, reconnectMax, connectionResult, reconnectNow,
    recordingResult,
    startPreview, startStream, stopStream, updateOverlay,
  } = useStreaming();

  // "Save video after streaming" outcome — arrives shortly after the stream
  // stops, once the file is finalised and handed to the photo library.
  useEffect(() => {
    if (!recordingResult) return;
    if (recordingResult.success) {
      dialog.alert(
        'Recording saved',
        'A copy of your broadcast is in your photo library.',
      );
    } else if (recordingResult.message) {
      dialog.alert('Recording not saved', recordingResult.message);
    }
  }, [recordingResult]);

  // Battery for the console status row — a broadcast is exactly the situation
  // where the operator can't pull the phone out to check. Polled slowly; the
  // reading is cheap but it never changes fast enough to matter.
  const [battery, setBattery] = useState(null);
  useEffect(() => {
    let cancelled = false;
    const read = async () => {
      const s = await readDeviceStatus();
      if (!cancelled && s.batteryLevel != null) {
        setBattery({level: s.batteryLevel, charging: !!s.batteryCharging});
      }
    };
    read();
    const id = setInterval(read, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const {
    state: score,
    display,
    board,
    awardPoint: awardPointRaw,
    removeLastPointFor,
    canRemovePoint,
    undo,
    redo,
    reset: resetScoreRaw,
    applyState,
    canUndo,
    canRedo,
    lastEvent,
    criticalPoint,
  } = useMatchScore({
    sport: sport ?? 'padel',
    ...scoringOverrides({scoringConfig, goldenPoint, setsToWin}, sport ?? 'padel'),
  });

  // Effective config for the manual score editor. Runs through the engine's
  // own defaultConfig so the editor sees exactly the normalised rules the
  // scoring engine is running (derived cap, point mode, set length).
  const manualConfig = useMemo(
    () =>
      sportMeta.engine.defaultConfig({
        ...sportMeta.config,
        ...scoringOverrides({scoringConfig, goldenPoint, setsToWin}, sport ?? 'padel'),
      }),
    [sportMeta, scoringConfig, goldenPoint, setsToWin, sport],
  );
  const [editScoreOpen, setEditScoreOpen] = useState(false);

  // ── On-air notice banner ────────────────────────────────────────────────
  // The engines already look a point ahead (criticalPoint) and know when the
  // match is done; `deriveNotice` turns that into the web's own wording. A
  // manual pick latches over the automatic one until cleared, mirroring the
  // web remotes' Tiebreak / Match Point buttons, and `noticeMuted` is the
  // "keep it off air" switch.
  // Star-point mode announces "Deuce 1" / "Deuce 2" before the deciding
  // "Star Point"; null for every other mode and sport.
  // `manualConfig` (not the raw route param) is the NORMALISED config, so this
  // reads the same point mode the engine is actually scoring with.
  const starDeuce = useMemo(
    () => (sport === 'padel' ? starDeuceOrdinal(score, manualConfig) : null),
    [sport, score, manualConfig],
  );
  const [manualNotice, setManualNotice] = useState(null);
  const [noticeMuted, setNoticeMuted] = useState(false);
  const autoNotice = useMemo(
    () =>
      deriveNotice({
        matchOver: score.matchOver,
        criticalPoint,
        inTiebreak: score.inTiebreak,
        isRally,
        starDeuce,
        sport,
      }),
    [score.matchOver, score.inTiebreak, criticalPoint, isRally, starDeuce, sport],
  );
  // The manual chips have to use the same spelling the engine would, or the
  // operator's pick reads differently from the automatic banner it replaces.
  const noticeOptions = useMemo(() => manualNotices(sport), [sport]);
  const {notice: onAirNotice, showNotice} = useMemo(
    () => resolveNotice({manual: manualNotice, auto: autoNotice, muted: noticeMuted}),
    [manualNotice, autoNotice, noticeMuted],
  );
  const switchServer = useCallback(
    () => applyState(s => ({...s, servingTeam: s.servingTeam === 'A' ? 'B' : 'A'})),
    [applyState],
  );

  // Live overlay-stack store (Program/Preview). Edits stage in preview; TAKE
  // commits to program. Score actions feed the canvas context directly, so
  // scoring is always instant-to-program regardless of staged structural edits.
  const overlayStore = useOverlayStack({initialStack: overlays || [], staged: true});

  // 1 Hz tick — only while something on screen is actually time-based (common
  // streams, countdowns, tickers, live-clock boards). A pure scoreboard stack
  // skips it, so the live screen isn't re-rendered every second while
  // broadcasting. Derived from the PROGRAM stack so adding a timed overlay on
  // air starts the clock, and removing the last one stops it.
  const needsTick =
    isCommon || (hasStack && stackHasDynamicLayers(overlayStore.program));

  // Scoring UI is only worth showing when a scoreboard is actually in the
  // stack. A stream can be sport-typed and still carry only lower thirds or a
  // title card — nothing that renders a score — and in that case the point
  // buttons, undo/redo, critical-point badge and manual notice all drive a
  // number that never reaches the broadcast.
  //
  // Checked against PROGRAM *and* PREVIEW: the controls should appear as soon
  // as a board is added, not only after TAKE, or you would be unable to score
  // the very layer you just staged. Presence is what counts, not `visible` —
  // hiding a board briefly should not pull the controls out from under you.
  const hasScoreboardLayer = useMemo(() => {
    if (!hasStack) return true; // legacy single-scoreboard path always has one
    return (
      stackHasScoreboard(overlayStore.program) || stackHasScoreboard(overlayStore.stack)
    );
  }, [hasStack, overlayStore.program, overlayStore.stack]);
  const showScoring = !isCommon && hasScoreboardLayer;
  useEffect(() => {
    if (!needsTick) return undefined;
    const id = setInterval(() => setCommonTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [needsTick]);

  const [overlayPanelOpen, setOverlayPanelOpen] = useState(false);
  const [overlayLibraryOpen, setOverlayLibraryOpen] = useState(false);
  // True while a layer row is being drag-reordered in the panel — freezes the
  // panel's scroll so the drag gesture doesn't fight the ScrollView.
  const [overlayPanelDragging, setOverlayPanelDragging] = useState(false);
  // Closing the panel commits any staged PREVIEW edits to PROGRAM (on air) so
  // the changes actually show on the live screen — otherwise Done looked like a
  // no-op (edits stayed in preview behind the Program/Preview/TAKE split). The
  // explicit TAKE button still commits without leaving the panel; Revert (shown
  // when dirty) is the way to discard before closing. Also dismisses the nested
  // library so it can't reappear already-open next time.
  const closeOverlayPanel = useCallback(() => {
    overlayStore.take();
    setOverlayLibraryOpen(false);
    setOverlayPanelOpen(false);
  }, [overlayStore]);

  const awardPoint = useCallback(
    team => {
      if (!matchStartRef.current) {
        matchStartRef.current = Date.now();
      }
      scorePointHaptic();
      awardPointRaw(team);
    },
    [awardPointRaw],
  );

  const resetScore = useCallback(() => {
    matchStartRef.current = null;
    matchSavePromptedRef.current = false;
    resetScoreRaw();
  }, [resetScoreRaw]);

  // Confirm-then-reset. Zeroes points, games, and sets but keeps team names
  // and the overlay visible. Operators use this between sets/matches with
  // the same lineup; the top-bar `Hide OVL` toggle handles the bare-camera
  // case separately.
  const handleResetScore = useCallback(() => {
    dialog.alert(
      'Reset Score?',
      isRally
        ? 'Zeroes points and games. Team names and overlay stay as they are.'
        : 'Zeroes points, games, and sets. Team names and overlay stay as they are.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: resetScore },
      ],
    );
  }, [resetScore, isRally]);

  const handleSaveMatch = useCallback(
    async finalState => {
      const durationSec = matchStartRef.current
        ? Math.max(0, Math.floor((Date.now() - matchStartRef.current) / 1000))
        : 0;

      // The padel engine only advances setsA/setsB/setHistory when a whole set
      // completes. For a match ended mid-set (typical when the user just
      // stops the stream), all the in-progress games would be lost. Capture
      // the partial set here so the history record reflects what the user
      // actually played.
      const hasPartialSet =
        finalState.gamesA > 0 ||
        finalState.gamesB > 0 ||
        finalState.inTiebreak ||
        finalState.pointsA > 0 ||
        finalState.pointsB > 0;
      // Rally sports have no games-within-a-set tier: setHistory entries hold
      // the finished game's POINT score in gamesA/gamesB (uniform shape across
      // engines), so an in-progress game must persist its points there too —
      // otherwise a mid-game save records a meaningless 0-0.
      const currentSet = hasPartialSet
        ? isRally
          ? {
            gamesA: finalState.pointsA,
            gamesB: finalState.pointsB,
            incomplete: true,
          }
          : {
            gamesA: finalState.gamesA,
            gamesB: finalState.gamesB,
            pointsA: finalState.pointsA,
            pointsB: finalState.pointsB,
            inTiebreak: !!finalState.inTiebreak,
            tiebreakA: finalState.tiebreakA ?? 0,
            tiebreakB: finalState.tiebreakB ?? 0,
            incomplete: true,
          }
        : null;

      // Mirror the completed sets and append the partial set (if any) so a
      // single consumer can read `setHistory` and get the full picture.
      const persistedSetHistory = currentSet
        ? [...finalState.setHistory, currentSet]
        : finalState.setHistory;

      try {
        await saveMatch({
          templateId: sourceTemplateId ?? null,
          sport: sport ?? 'padel',
          teamA: teamA || 'Team A',
          teamB: teamB || 'Team B',
          finalScore: {
            setsA: finalState.setsA,
            setsB: finalState.setsB,
            setHistory: persistedSetHistory,
            currentSet,
          },
          setHistory: persistedSetHistory,
          winner: finalState.winner,
          goldenPoint: !!goldenPoint,
          durationSec,
          streamedTo: platform ?? null,
          watchUrl: watchUrl ?? null,
        });
      } catch (e) {
        dialog.alert('Save failed', e?.message || 'Could not save match.');
      }
    },
    [teamA, teamB, sport, sourceTemplateId, goldenPoint, platform, watchUrl, isRally],
  );

  const [overlayVisible, setOverlayVisible] = useState(true);
  const [isCourtSwapped, setIsCourtSwapped] = useState(false);
  const [streamEnded, setStreamEnded] = useState(false);
  // 3-2-1 go-live countdown (null = not counting). Ending spinner overlay
  // during teardown. Both are pure-UI overlays over the frozen feed. The
  // countdown caption carries the orientation reminder (the encoder is
  // configured once at startStream — RTMP cannot renegotiate frame size, so
  // the orientation is locked from here on and the caption says so).
  const [countdown, setCountdown] = useState(null);
  const [ending, setEnding] = useState(false);
  // True from screen focus until the native preview reports back that the
  // capture session is running. Drives the "Starting camera…" placeholder so
  // the brief camera warmup never reads as a broken black screen.
  const [cameraStarting, setCameraStarting] = useState(!fromPreview);
  // Set by the watchdog when the camera never came up. Distinct from
  // cameraStarting: one means "wait", the other means "this is not going to
  // happen, here is what you can do about it".
  const [cameraFailed, setCameraFailed] = useState(false);
  // Which await the startup sequence is currently sitting on. Shown under the
  // spinner and logged with timings, because "Starting camera…" on its own
  // cannot distinguish a slow permission round-trip from a parked native
  // preview promise — and those have completely different fixes.
  //
  // 'mounting' MUST stay distinct from the first real phase. It was initialised
  // to 'permissions' at first, which made "stuck at permissions" and "the
  // startup never ran" render identically — and the latter is exactly what was
  // happening. An initial value that collides with a real state is not an
  // instrument, it is camouflage.
  const [cameraPhase, setCameraPhase] = useState('mounting');
  const [finalDuration, setFinalDuration] = useState(0);
  const isInitialFocusRef = useRef(true);
  // Bottom sheet of less-frequent actions (Reset, overlay toggle, share).
  // Decluttering the sidebar keeps the primary scoring controls high-contrast
  // and easy to hit during a match.
  const [moreOpen, setMoreOpen] = useState(false);
  const [panelHidden, setPanelHidden] = useState(false);
  const panelProgress = useSharedValue(1);
  const panelPortraitSv = useSharedValue(
    streamOrientation === ORIENTATION.PORTRAIT ? 1 : 0,
  );
  const portraitOpenH = useSharedValue(winH * 0.53);
  useEffect(() => {
    panelPortraitSv.value = streamOrientation === ORIENTATION.PORTRAIT ? 1 : 0;
  }, [streamOrientation, panelPortraitSv]);
  useEffect(() => {
    portraitOpenH.value = winH * 0.53;
  }, [winH, portraitOpenH]);
  const togglePanel = useCallback(() => {
    setPanelHidden(v => {
      const next = !v;
      panelProgress.value = withTiming(next ? 0 : 1, PANEL_SLIDE);
      return next;
    });
  }, [panelProgress]);
  const panelClipStyle = useAnimatedStyle(() => {
    const p = panelProgress.value;
    if (panelPortraitSv.value) {
      return {
        height: portraitOpenH.value * p,
        overflow: 'hidden',
        opacity: interpolate(p, [0, 0.28, 1], [0, 1, 1]),
      };
    }
    return {
      width: PANEL_W * p,
      overflow: 'hidden',
      flexGrow: 0,
      flexShrink: 0,
      opacity: interpolate(p, [0, 0.28, 1], [0, 1, 1]),
    };
  });
  const panelInnerStyle = useAnimatedStyle(() => {
    const p = panelProgress.value;
    if (panelPortraitSv.value) {
      return {transform: [{translateY: interpolate(p, [0, 1], [32, 0])}]};
    }
    return {transform: [{translateX: interpolate(p, [0, 1], [32, 0])}]};
  });
  const panelRevealStyle = useAnimatedStyle(() => ({
    opacity: interpolate(panelProgress.value, [0, 0.5, 1], [1, 0, 0]),
  }));
  const [editPlayersOpen, setEditPlayersOpen] = useState(false);

  // Rename mid-stream: state drives everything on screen and in the burn-in;
  // the template is patched too so the change sticks for the next stream.
  const handleSavePlayers = useCallback(
    (a, b) => {
      setTeamA(a);
      setTeamB(b);
      setEditPlayersOpen(false);
      if (sourceTemplateId) {
        setTemplateTeams(sourceTemplateId, {teamA: a, teamB: b}).catch(() => {});
      }
    },
    [sourceTemplateId],
  );
  // Team flags shown on the boards — editable live. Seeded from the launch
  // params; a change updates the burned board instantly (stackContext deps) and
  // persists back to the template so it sticks for next time.
  const [flagA, setFlagA] = useState(initialFlagA);
  const [flagB, setFlagB] = useState(initialFlagB);
  const [flagPicker, setFlagPicker] = useState(null); // 'A' | 'B' | null
  const onPickFlag = useCallback(
    item => {
      const side = flagPicker;
      if (side === 'A') setFlagA(item.url);
      else if (side === 'B') setFlagB(item.url);
      if (sourceTemplateId) {
        setTemplateFlags(sourceTemplateId, side === 'A' ? {flagA: item.url} : {flagB: item.url}).catch(() => {});
      }
    },
    [flagPicker, sourceTemplateId],
  );
  const scoreBoardRef = useRef(null);
  const viewShotRef = useRef(null);
  // True once this stream has gone live (drives the draft → live → previous
  // status writes). Declared up here so handleStart can set it optimistically.
  const wasLiveRef = useRef(false);
  // Tracks the last-captured overlay state so we skip identical re-captures
  // and the last-emitted timestamp so we throttle the bridge round trip.
  // PNG encode + base64 transfer + native decode is the most expensive
  // part of the overlay pipeline; skipping no-op captures is a big win.
  const lastOverlayHashRef = useRef('');
  const lastCaptureAtRef = useRef(0);
  const pendingCaptureRef = useRef(null);

  // Match duration tracking: starts on first point, frozen when matchOver flips.
  const matchStartRef = useRef(null);
  const matchSavePromptedRef = useRef(false);

  // Single, reliable save prompt: once the stream has ended, offer to save if
  // any points were played. Driven off `streamEnded` (not the End-Stream
  // dialog's button press) so it always fires after that dialog closes, via
  // the dialog queue — no timing hacks. The old mid-match "Match Complete"
  // dialog was removed (it interrupted the live broadcast and pre-empted this
  // prompt); ScoringToast already announces the result on screen.
  useEffect(() => {
    if (!streamEnded) return;
    if (isCommon) return; // common streams have no match to save
    if (matchSavePromptedRef.current) return;
    const anyPoints =
      !!matchStartRef.current ||
      score.setsA > 0 ||
      score.setsB > 0 ||
      (score.setHistory && score.setHistory.length > 0);
    if (!anyPoints) return;
    matchSavePromptedRef.current = true;
    dialog.alert('Save Match?', 'Save the current score to your match history?', [
      { text: 'Skip', style: 'cancel' },
      { text: 'Save', onPress: () => handleSaveMatch(score) },
    ]);
  }, [streamEnded, score, handleSaveMatch, isCommon]);

  // The startup sequence itself, deliberately NOT tied to the focus effect.
  // Idempotent: startPreview short-circuits when a session is already running
  // (iOS) or rebinds to the current surface (Android), so calling it twice is
  // cheap and safe. That is what lets the mount-level safety net below re-run
  // it without coordinating with the focus effect.
  const cameraUpRef = useRef(false);
  const startupRanRef = useRef(false);
  const pendingTeardownRef = useRef(null);
  const startCamera = useCallback(
    async reason => {
      startupRanRef.current = true;
      try {
        setCameraPhase('permissions');
        const { granted, neverAskAgain } = await ensureStreamPermissions();
        if (!granted) {
          showStreamPermissionAlert(neverAskAgain);
          return;
        }
        setCameraPhase('preview');
        await startPreview();
        setCameraPhase('ready');
        cameraUpRef.current = true;
        setCameraFailed(false);
      } catch (e) {
        setCameraFailed(true);
      } finally {
        // Deliberately unguarded. A stale `false` renders a usable screen; a
        // stale `true` renders an inescapable spinner.
        setCameraStarting(false);
      }
    },
    [startPreview],
  );

  // Own the camera only while this screen is focused. React Navigation keeps
  // the previous screen mounted on push, so unmount-driven teardown isn't
  // enough — the native camera would stay bound to the wrong OpenGlView.
  useFocusEffect(
    useCallback(() => {
      const shouldShowLoader = !fromPreview || !isInitialFocusRef.current;
      if (shouldShowLoader) {
        setCameraStarting(true);
      }
      isInitialFocusRef.current = false;
      // A re-focus within the teardown window means the previous blur was
      // churn, not an exit — cancel the pending release.
      if (pendingTeardownRef.current) {
        clearTimeout(pendingTeardownRef.current);
        pendingTeardownRef.current = null;
      }
      startCamera('focus');

      return () => {
        cameraUpRef.current = false;
        // DEFERRED TEARDOWN, not immediate.
        //
        // Entering this screen rotates the device (it is landscape-locked,
        // everything else is portrait), and that rotation makes React
        // Navigation blur and re-focus in quick succession. An immediate
        // stopStream() on each of those destroyed the capture session as fast
        // as startCamera could bring it up — the camera never won, and the
        // placeholder sat on its first phase forever because each cleanup also
        // cleared the watchdog that was supposed to rescue it.
        //
        // Waiting a beat costs nothing on a real exit (the next screen does not
        // need the camera within 400ms) and makes transient churn free.
        pendingTeardownRef.current = setTimeout(() => {
          pendingTeardownRef.current = null;
          stopStream();
        }, TEARDOWN_GRACE_MS);
      };
    }, [startCamera, stopStream, fromPreview]),
  );

  // Release the camera for good when the screen actually goes away, even if the
  // grace timer above is still pending.
  useEffect(
    () => () => {
      if (pendingTeardownRef.current) {
        clearTimeout(pendingTeardownRef.current);
        pendingTeardownRef.current = null;
        stopStream();
      }
    },
    [stopStream],
  );

  // MOUNT-LEVEL SAFETY NET.
  //
  // "Starting camera…" is a full-screen placeholder with no way out, so nothing
  // about it may depend on an effect that might not run. It previously did: the
  // startup AND its watchdog both lived inside useFocusEffect, so when that
  // effect did not fire — which is exactly what happened arriving here straight
  // from the Go Live tab — the screen sat on its initial state forever with no
  // timeout to rescue it.
  //
  // These two timers are armed on mount and cannot be cancelled by focus
  // churn: one re-runs the startup if the focus effect never did, the other
  // guarantees the spinner is replaced by an actionable error no matter what.
  useEffect(() => {
    const fallback = setTimeout(() => {
      if (startupRanRef.current) return;
      setCameraStarting(true);
      startCamera('mount-fallback');
    }, 700);

    const hardStop = setTimeout(() => {
      if (cameraUpRef.current) return;
      setCameraStarting(false);
      setCameraFailed(true);
    }, CAMERA_START_TIMEOUT_MS);

    return () => {
      clearTimeout(fallback);
      clearTimeout(hardStop);
    };
  }, [startCamera]);

  // THIS SCREEN LOCKS ITS OWN ORIENTATION — after its push transition ends,
  // never before. The ordering is the product of three measured failures:
  //
  //  - Rotating DURING the push (App.js's state listener fired the lock the
  //    moment the route changed) piled the push transition, the rotation and
  //    the camera hand-over onto one main-thread window: a 9-second freeze on
  //    an iPhone 14.
  //  - Rotating BEFORE navigating (GoLive awaited the lock, then pushed) hit
  //    a react-native-screens sizing bug: a screen freshly pushed into an
  //    already-landscape world gets PORTRAIT layout dimensions from Fabric —
  //    native container full-screen, React content a portrait-shaped column,
  //    with the viewfinder showing through beside it.
  //  - Rotating an ALREADY-MOUNTED screen is the one path that provably works
  //    (every mounted screen relaid out perfectly in all of the above runs).
  //
  // So: push in portrait like any other screen, and once the transition is
  // done and this screen is mounted and settled, rotate it. transitionEnd is
  // the precise signal; the timeout is a belt-and-braces fallback for entry
  // paths that skip the animation (it fires the same idempotent lock).
  //
  // `orientationSettled` is the sequencing gate for everything that renders
  // heavily on this screen — above all the auto-start ceremony. On the Go Live
  // path the camera arrives WARM (handed over from the viewfinder), so
  // auto-start used to fire within milliseconds of mount and put the
  // full-screen orientation notice + countdown into the SAME window as the
  // push transition and the rotation. Release-build timing made those commits
  // collide inside react-native-screens: on device the pushed screen never
  // presented at all (the viewfinder stayed visible while the ceremony and
  // even startStream ran invisibly); on the simulator it presented with the
  // control panel laid out portrait inside a landscape frame. The Stream Setup
  // path never broke — it has no auto-start, so its first heavy render always
  // came after the rotation. Gating auto-start on the lock's settle promise
  // (which includes the rotation animation tail) restores that ordering for
  // every entry path.
  const orientationLockedRef = useRef(false);
  const [orientationSettled, setOrientationSettled] = useState(false);
  useEffect(() => {
    let alive = true;
    const lockNow = async () => {
      if (orientationLockedRef.current) return;
      orientationLockedRef.current = true;
      await StreamingBridge.lockOrientation(
        interfaceOrientation || screenOrientation(streamOrientation),
      );
      if (alive) setOrientationSettled(true);
    };
    const unsub = navigation.addListener('transitionEnd', e => {
      if (!e?.data?.closing) {
        lockNow();
      }
    });
    // Fallback for entries whose transition events never arrive. It must not
    // fire while a push animation is in flight (rotating mid-transition is
    // the measured ~9s main-thread freeze) — so when a transition STARTS, the
    // fallback is pushed out to 3s rather than cancelled: far beyond any
    // animation, but still guaranteed to run. Cancelling it outright left the
    // lock (and the whole ceremony) hanging if transitionEnd was dropped.
    let fallback = setTimeout(lockNow, 800);
    const unsubStart = navigation.addListener('transitionStart', e => {
      if (!e?.data?.closing) {
        clearTimeout(fallback);
        fallback = setTimeout(lockNow, 3000);
      }
    });
    return () => {
      alive = false;
      unsub();
      unsubStart();
      clearTimeout(fallback);
    };
    // streamOrientation derives from route params — fixed for this screen's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);

  // Push the chosen anchor down to native compositing. Re-emitted if the
  // user ever changes it mid-screen (not exposed today, but the call is
  // idempotent so cheap to re-run on mount/change).
  useEffect(() => {
    if (StreamingBridge.setOverlayPosition) {
      // A stack composites as one full-frame canvas -> native "fill" mode.
      StreamingBridge.setOverlayPosition(hasStack ? 'fill' : overlayPosition);
    }
  }, [overlayPosition, hasStack]);

  // ── Camera controls: switch, tap-to-focus, pinch-to-zoom ──
  //
  // Now shared with the Go Live viewfinder via useCameraGestures. The version
  // that lived here built its PanResponder inside `useRef(PanResponder.create(
  // ...))`, which keeps the value from the FIRST render — so the handlers
  // closed over previewLayout = {0, 0} forever and the tap-to-focus branch,
  // guarded by `previewLayout.width > 0`, could never run. The hook reads
  // layout from a ref at gesture time instead, so there is nothing to go stale.
  // Camera capabilities — drives the lens rail, torch visibility and the
  // Camera Pro strip. Re-read after every flip (front/back differ on all
  // three), and bump cameraGen so the Pro strip remounts: flipping resets the
  // device's own exposure/focus/WB and the chips must agree.
  const [camCaps, setCamCaps] = useState(null);
  const [cameraGen, setCameraGen] = useState(0);
  const [proOpen, setProOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    StreamingBridge.getCameraCapabilities().then(c => {
      if (!cancelled && c) setCamCaps(c);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const gestures = useCameraGestures({
    minZoom: camCaps?.minZoom ?? 1,
    maxZoom: Math.min(camCaps?.maxZoom ?? 5, 10),
    // Swipe left across the viewfinder opens the overlay panel — the same thing
    // the Layers button does, within reach of the hand already holding the
    // phone. Undefined for a legacy single-scoreboard stream, which has no
    // stack to manage and therefore no panel to open.
    onSwipeLeft: hasStack ? () => setOverlayPanelOpen(true) : undefined,
    // Double tap flips, the same as on the Go Live viewfinder. Mid-broadcast
    // this is the difference between switching to the presenter and hunting for
    // a 38pt button with the phone at arm's length.
    onDoubleTap: () => handleSwitchCamera(),
  });
  const zoomFactor = gestures.zoom;
  // Real optical stops when the hardware reports them; the historical digital
  // presets otherwise (old binaries resolve capabilities as null).
  const lensStops = useMemo(() => {
    const stops = deriveLensStops(camCaps);
    return stops.length > 1 ? stops : [1.0, 1.5, 2.5];
  }, [camCaps]);

  const handleZoomPreset = useCallback((factor) => {
    gestures.applyZoom(factor);
  }, [gestures]);

  // A dark veil pulsed over the PREVIEW while the camera swaps. Switching
  // capture devices tears the session down and brings another up, and for those
  // few frames the preview shows whatever it has. Covering it turns a glitch
  // into a transition. Local only — it sits over the preview, not over the
  // overlay canvas, and it is not composited into the encoded frame.
  const flipVeil = useRef(new Animated.Value(0)).current;
  const handleSwitchCamera = useCallback(async () => {
    Animated.sequence([
      Animated.timing(flipVeil, {toValue: 1, duration: 90, useNativeDriver: true}),
      Animated.delay(70),
      Animated.timing(flipVeil, {toValue: 0, duration: 260, useNativeDriver: true}),
    ]).start();
    try {
      gestures.resetZoom();
      // Flipping to the front camera kills the torch — reflect that in the UI.
      setTorchOn(false);
      await StreamingBridge.switchCamera();
      setCameraGen(g => g + 1);
      const c = await StreamingBridge.getCameraCapabilities();
      if (c) setCamCaps(c);
    } catch (e) {
      dialog.alert('Switch failed', e?.message || 'Could not switch camera');
    }
  }, [gestures, flipVeil]);

  // Live quick toggles — mic mute + torch ("flash").
  const [muted, setMuted] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  // Operator-facing live chat (YouTube polling / Twitch anonymous IRC).
  // Off by default — chat costs API quota on YouTube, so it only runs while
  // the operator actually shows it.
  const chatSupported = platform === 'youtube' || platform === 'twitch';
  const [chatOpen, setChatOpen] = useState(false);
  const chat = useLiveChat({
    platform,
    watchUrl,
    enabled: chatOpen && chatSupported,
  });


  // Audience numbers for the HUD + the end-of-stream summary (PRISM-style).
  const liveStats = useLiveStats({
    platform,
    watchUrl,
    enabled: status === STREAM_STATUS.LIVE,
  });
  const handleToggleMute = useCallback(() => {
    setMuted(m => {
      const next = !m;
      StreamingBridge.setMuted(next);
      return next;
    });
  }, []);
  const handleToggleFlash = useCallback(() => {
    setTorchOn(on => {
      const next = !on;
      StreamingBridge.setTorch(next);
      return next;
    });
  }, []);

  // Slow pulse halo behind the GO LIVE dot — signals "ready to broadcast".
  const livePulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(livePulse, { toValue: 1, duration: 1500, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [livePulse]);
  // Halo now sits behind the 62px round GO LIVE button — a gentle 1.45x
  // breath, not the 2.6x burst the old 10px dot needed to be visible.
  const goHaloScale = livePulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] });
  const goHaloOpacity = livePulse.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.45, 0, 0] });

  // Build a tiny hash of the values the scoreboard component actually renders.
  // If the hash didn't change, the captured PNG would be byte-identical, so we
  // skip the entire view-shot → base64 → native-decode round trip.
  const overlayHash = isCommon
    ? `common|${overlayVisible ? 1 : 0}|${commonTick}|${Object.keys(commonTriggers).filter(k => commonTriggers[k]).join(',')}`
    : `${overlayVisible ? 1 : 0}|${isCourtSwapped ? 1 : 0}|${teamA}|${teamB}|${display.pointsA}|${display.pointsB}|` +
      `${score.gamesA}|${score.gamesB}|${score.setsA}|${score.setsB}|${score.servingTeam || ''}`;

  // Sport-neutral board props (sets columns, flags, seeds, sponsors), honouring
  // the same court-swap as the flat props. Spread into both scoreboard copies.
  const sbBoardProps = useMemo(() => {
    const cols = isCourtSwapped
      ? board.columns.map(c => ({a: c.b, b: c.a, current: c.current}))
      : board.columns;
    const cells = isCourtSwapped
      ? (board.cells || []).map(c => ({a: c.b, b: c.a}))
      : board.cells || [];
    // Never-empty rule, matching the web: fall back to the sport's placeholder
    // crest when none is set (Brazil / Spain for every sport this app has).
    const effFlagA = flagA || getPlaceholderCrest(sport, 0);
    const effFlagB = flagB || getPlaceholderCrest(sport, 1);
    return {
      ...scoreboardProps,
      sets: cols,
      cells,
      boxModel: board.boxModel,
      bestOf: board.bestOf,
      matchOver: !!score.matchOver,
      showPoints: board.points != null,
      flagA: isCourtSwapped ? effFlagB : effFlagA,
      flagB: isCourtSwapped ? effFlagA : effFlagB,
      seedA: isCourtSwapped ? seedB : seedA,
      seedB: isCourtSwapped ? seedA : seedB,
      teamAColor: isCourtSwapped ? teamBColor : teamAColor,
      teamBColor: isCourtSwapped ? teamAColor : teamBColor,
      logoA: isCourtSwapped ? teamBLogoUrl : teamALogoUrl,
      logoB: isCourtSwapped ? teamALogoUrl : teamBLogoUrl,
      sponsors,
      notice: onAirNotice,
      showNotice,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, isCourtSwapped, flagA, flagB, seedA, seedB, teamAColor, teamBColor, teamALogoUrl, teamBLogoUrl, sponsors, onAirNotice, showNotice]);

  // Live match clock (MM:SS) — counts from the first point (matchStartRef) and
  // is re-derived every commonTick (1 Hz). Boards that show a clock (e.g. the
  // full-screen padel board) read ctx.clock; others ignore it. Recomputed via
  // the commonTick dep so it advances each second.
  const matchClock = useMemo(
    () => formatClock(matchStartRef.current ? Math.floor((Date.now() - matchStartRef.current) / 1000) : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commonTick],
  );

  // Shared render context for the overlay-stack compositor: live score data for
  // scoreboard layers + tick/triggers for timed/triggered graphics.
  // Control-panel padding. In landscape the panel spans the full height and
  // owns the status-bar inset; in portrait it sits UNDER the stage, which has
  // already cleared that, so its top padding is plain interior spacing and the
  // side insets become its own.
  const panelPad =
    streamOrientation === ORIENTATION.PORTRAIT
      ? {
          paddingTop: 10,
          paddingLeft: insets.left + 14,
          paddingRight: insets.right + 14,
          paddingBottom: Math.max(insets.bottom, 10) + 12,
        }
      : {
          paddingTop: insets.top + 10,
          paddingRight: insets.right + 10,
          paddingBottom: Math.max(insets.bottom, 10) + 12,
        };

  // Stage safe-area padding — keeps the letterboxed frame and every overlay
  // riding on the stage (chat, toasts, badges) clear of the notch / Dynamic
  // Island. The stage owns the screen edge the system UI lives on: left in
  // landscape, top (plus both sides) in portrait. Yoga offsets absolutely
  // positioned children by parent padding, so this one padding covers them
  // all; the broadcast is untouched (frames come from the camera pipeline).
  const stagePad =
    streamOrientation === ORIENTATION.PORTRAIT
      ? {paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right}
      : {paddingTop: insets.top, paddingLeft: insets.left};
  const stagePadH = (stagePad.paddingLeft || 0) + (stagePad.paddingRight || 0);
  const stagePadV = stagePad.paddingTop || 0;

  const stackContext = useMemo(
    () => ({
      sport,
      board,
      display,
      score,
      teamA,
      teamB,
      flagA,
      flagB,
      seedA,
      seedB,
      teamAColor,
      teamBColor,
      logoA: teamALogoUrl,
      logoB: teamBLogoUrl,
      sponsors,
      isCourtSwapped,
      tick: commonTick,
      triggers: commonTriggers,
      clock: matchClock,
      notice: onAirNotice,
      showNotice,
    }),
    [sport, board, display, score, teamA, teamB, flagA, flagB, seedA, seedB, teamAColor, teamBColor, teamALogoUrl, teamBLogoUrl, sponsors, isCourtSwapped, commonTick, commonTriggers, matchClock, onAirNotice, showNotice],
  );

  // Throttle window. Padel scoring is sparse but undo/reset can fire fast, and
  // serving rotation flips with every game. 250ms keeps the overlay
  // visually responsive without flooding the encoder thread.
  const OVERLAY_MIN_INTERVAL_MS = 250;

  const captureAndPushOverlay = useCallback(() => {
    if (!viewShotRef.current || !overlayVisible) return;
    viewShotRef.current
      .capture()
      .then(base64Uri => {
        const base64 = base64Uri.replace(/^data:image\/png;base64,/, '');
        updateOverlay(base64);
      })
      .catch(e => console.warn('Overlay capture failed:', e));
  }, [overlayVisible, updateOverlay]);

  // Stack capture path. Drives the same ViewShot ref off the PROGRAM stack +
  // live score, so a TAKE (program change) or a scored point recomposites and
  // pushes one full-frame PNG. Enabled only when a stack is present; the legacy
  // capture effect below is gated off in that case.
  const stackHashStr = hasStack
    ? `${overlayVisible ? 1 : 0}|${overlayStackHash(overlayStore.program, stackContext)}`
    : '';
  const {captureNow: captureStackNow} = useStackCapture({
    viewShotRef,
    hash: stackHashStr,
    enabled: hasStack && overlayVisible,
    updateOverlay,
    minIntervalMs: OVERLAY_MIN_INTERVAL_MS,
  });

  // Re-capture only when the rendered overlay would actually change, and
  // never more than once per OVERLAY_MIN_INTERVAL_MS. If a change arrives
  // inside the cooldown, defer it to a trailing-edge timer so the final
  // state always reaches the wire.
  useEffect(() => {
    if (hasStack) return; // stack path handles its own capture above
    if (overlayHash === lastOverlayHashRef.current) return;
    lastOverlayHashRef.current = overlayHash;
    const now = Date.now();
    const sinceLast = now - lastCaptureAtRef.current;
    if (pendingCaptureRef.current) {
      clearTimeout(pendingCaptureRef.current);
      pendingCaptureRef.current = null;
    }
    if (sinceLast >= OVERLAY_MIN_INTERVAL_MS) {
      lastCaptureAtRef.current = now;
      captureAndPushOverlay();
    } else {
      pendingCaptureRef.current = setTimeout(() => {
        pendingCaptureRef.current = null;
        lastCaptureAtRef.current = Date.now();
        captureAndPushOverlay();
      }, OVERLAY_MIN_INTERVAL_MS - sinceLast);
    }
    return () => {
      if (pendingCaptureRef.current) {
        clearTimeout(pendingCaptureRef.current);
        pendingCaptureRef.current = null;
      }
    };
  }, [overlayHash, captureAndPushOverlay, hasStack]);

  const handleStart = useCallback(async () => {
    if (!rtmpUrl && !pendingIngestRef.current) {
      dialog.alert('Error', 'No RTMP URL configured.');
      return;
    }
    const { granted, neverAskAgain } = await ensureStreamPermissions();
    if (!granted) {
      showStreamPermissionAlert(neverAskAgain);
      return;
    }
    setStreamEnded(false);
    setFinalDuration(0);
    // Optimistically flag the stream LIVE the moment the user commits to going
    // live, so the Home Live tab + badge update instantly. Best-effort — a
    // failed status write must never block the broadcast.
    if (sourceTemplateId) {
      wasLiveRef.current = true;
      setTemplateStatus(sourceTemplateId, 'live').catch(() => {});
    }
    // START CONNECTING NOW, behind the ceremony — not after it. RTMP connect
    // plus encoder prep costs one to two seconds, and running it under the
    // notice + 3-2-1 (which the user is watching anyway) is what makes "1"
    // mean live instead of "now we start connecting". On the pipelined path
    // the ingest URL itself is still resolving — await it here, still behind
    // the ceremony, so the YouTube round trips and the countdown share the
    // same wall clock. startStream never rejects (useStreaming converts
    // failures into ERROR status); an ingest failure surfaces through the
    // ingestError overlay when the ceremony clears.
    const connecting = (async () => {
      let url = rtmpUrl;
      if (!url && pendingIngestRef.current) {
        try {
          const r = await pendingIngestRef.current;
          url = r.rtmpUrl;
        } catch (e) {
          return; // ingestError state (set by the collect effect) shows the overlay
        }
      }
      if (url) await startStream(url, streamConfig);
    })();
    // One 3-second ceremony, PRISM cadence: the 3-2-1 countdown carries the
    // orientation reminder as its caption. The separate 1.2s notice phase
    // before the countdown was pure added latency — the same information
    // reads fine on the countdown overlay while the operator lifts and
    // frames the phone.
    await new Promise(resolve => {
      let n = 3;
      setCountdown(n);
      const tick = () => {
        n -= 1;
        if (n > 0) {
          setCountdown(n);
          setTimeout(tick, 1000);
        } else {
          setCountdown(null);
          resolve();
        }
      };
      setTimeout(tick, 1000);
    });
    await connecting;
    // Push initial overlay
    if (hasStack) {
      captureStackNow();
    } else {
      captureAndPushOverlay();
    }
  }, [rtmpUrl, streamConfig, startStream, captureAndPushOverlay, hasStack, captureStackNow, sourceTemplateId]);

  // Auto-start for streams launched straight from the Go Live viewfinder.
  //
  // Waits for the camera, because handleStart's first visible beat is the
  // orientation notice and it would be absurd to narrate the framing over a
  // black rectangle. Fires exactly once: the ref guard means a re-render, a
  // reconnect, or coming back from the background never re-triggers a
  // broadcast the user did not ask for.
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (!autoStart || autoStartedRef.current) return;
    // Pipelined path: the ceremony may start while the ingest URL is still
    // resolving (handleStart awaits it behind the countdown) — but never
    // start a ceremony into a broadcast that already failed to prepare.
    if (ingestError) return;
    if (cameraStarting || (!rtmpUrl && !ingestPending)) return;
    // Wait for the screen to be pushed, rotated and SETTLED before starting
    // the ceremony. The camera is warm on this path, so without this gate the
    // notice/countdown rendered inside the push+rotation window — see the
    // orientation-lock effect above for the release-only breakage that caused.
    if (!orientationSettled) return;
    // Never auto-start onto a camera that failed to come up: the operator
    // would get a countdown followed by a broadcast of nothing.
    if (cameraFailed) return;
    autoStartedRef.current = true;
    handleStart();
  }, [autoStart, cameraStarting, cameraFailed, rtmpUrl, ingestPending, ingestError, orientationSettled, handleStart]);

  const finishStream = useCallback(async (endOnYouTube) => {
    // Capture duration before stopStream resets it.
    setFinalDuration(duration);
    setEnding(true);
    if (endOnYouTube) {
      // Explicitly complete the broadcast so the video finalises immediately
      // instead of lingering "live" until YouTube's auto-stop notices the
      // feed is gone. Best-effort: the encoder stops either way.
      const videoId = videoIdFromWatchUrl(watchUrl);
      if (videoId) await endYouTubeBroadcast(videoId).catch(() => {});
    }
    await stopStream();
    setEnding(false);
    // Flipping streamEnded drives the save prompt (effect above) once the
    // End-Stream dialog has closed — no timing hacks, no double-prompt.
    setStreamEnded(true);
  }, [stopStream, duration, watchUrl]);

  const handleStop = useCallback(() => {
    dialog.alert('End Stream', 'Stop the live stream?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: () => {
          // PRISM's second question, same semantics: ending on YouTube
          // finalises the video now; keeping it open leaves the session for
          // YouTube's auto-stop (~a minute after the feed drops).
          if (platform === 'youtube' && watchUrl) {
            dialog.alert(
              'End the YouTube session too?',
              'End it to finish the video now. Keep it and YouTube closes it itself about a minute after the feed stops.',
              [
                { text: 'Keep', onPress: () => finishStream(false) },
                { text: 'End on YouTube', style: 'destructive', onPress: () => finishStream(true) },
              ],
            );
          } else {
            finishStream(false);
          }
        },
      },
    ]);
  }, [platform, watchUrl, finishStream]);

  // Stream lifecycle → templates.status, so the Home tabs (Live / Drafts /
  // Previous) and the card badges reflect reality. 'live' is written
  // optimistically in handleStart (the GO LIVE tap); here we flip it back to
  // 'previous' once the stream actually ends — stopped (IDLE) or terminally
  // failed (ERROR) after having gone live. The wasLiveRef guard means a stream
  // that never went live stays a draft, and the RECONNECTING state doesn't
  // prematurely mark it previous. Best-effort: errors are swallowed.
  useEffect(() => {
    if (!sourceTemplateId) return;
    if (
      wasLiveRef.current &&
      (status === STREAM_STATUS.IDLE || status === STREAM_STATUS.ERROR)
    ) {
      wasLiveRef.current = false;
      setTemplateStatus(sourceTemplateId, 'previous').catch(() => {});
    }
  }, [status, sourceTemplateId]);

  const handleStreamAgain = useCallback(async () => {
    setCameraStarting(true);
    setStreamEnded(false);
    setFinalDuration(0);
    // Re-attach the camera session so the preview is live again before GO LIVE.
    await startPreview();
    setCameraStarting(false);
  }, [startPreview]);

  const handleShareWatchUrl = useCallback(async () => {
    if (!watchUrl) return;
    try {
      await Share.share({
        message: `Watch ${teamA || 'Team A'} vs ${teamB || 'Team B'} live: ${watchUrl}`,
        url: watchUrl, // iOS uses url; Android falls back to message.
      });
    } catch (e) {
      console.warn('Share failed:', e);
    }
  }, [watchUrl, teamA, teamB]);

  const handleBack = useCallback(() => {
    if (status === STREAM_STATUS.LIVE || status === STREAM_STATUS.CONNECTING) {
      dialog.alert('Stream is Active', 'Stop the stream before leaving.', [
        { text: 'OK' },
      ]);
      return;
    }
    navigation.goBack();
  }, [status, navigation]);

  const canStart =
    status === STREAM_STATUS.IDLE || status === STREAM_STATUS.ERROR;

  // Props for one half of the bottom score HUD. Rally engines keep games-won
  // in setsA/setsB (no games-within-a-set tier), so the meta line differs.
  const teamHUDProps = team => {
    const isA = team === 'A';
    return {
      label: ((isA ? teamA : teamB) || `Team ${team}`).toUpperCase(),
      point: isA ? display.pointsA : display.pointsB,
      meta: isRally
        ? `GAMES ${isA ? score.setsA : score.setsB}`
        : `G ${isA ? score.gamesA : score.gamesB} · S ${isA ? score.setsA : score.setsB}`,
      tint: isA ? '#4DABF7' : '#22C55E',
      serving: score.servingTeam === team,
      disabled: score.matchOver,
      onPress: () => awardPoint(team),
      // Minus works even when the match is over — taking back the match
      // point is exactly when you need it.
      onMinus: () => removeLastPointFor(team),
      minusDisabled: !canRemovePoint[team],
    };
  };
  const leftTeam = isCourtSwapped ? 'B' : 'A';
  const rightTeam = isCourtSwapped ? 'A' : 'B';

  return (
    // Row in landscape (stage | control panel), column in portrait (stage on
    // top, controls beneath). Side-by-side in portrait would give the 9:16
    // preview roughly a third of a phone's width — the operator would be
    // scoring against a thumbnail of their own broadcast.
    <View style={[styles.root, streamOrientation === ORIENTATION.PORTRAIT && styles.rootPortrait]}>
      {/* ── LEFT: camera stage ──
           The feed and the burned-in overlay live here and nothing covers
           them; every control sits in the right panel. */}
      <View
        style={[styles.stage, stagePad]}
        onLayout={e =>
          // onLayout reports the border box; the frame must fit the padded
          // CONTENT box, so the safe-area padding is subtracted here.
          setStageSize({
            width: e.nativeEvent.layout.width - stagePadH,
            height: e.nativeEvent.layout.height - stagePadV,
          })
        }>
      {/* Broadcast frame — camera + burned-in overlays, letterboxed 16:9. */}
      <View style={[styles.frame, {width: frameW, height: frameH}]}>
      {/* Camera Preview — fills the frame. Wrapper view captures gestures
          (tap-to-focus, pinch-to-zoom) and measures bounds to translate
          touches into normalized device coordinates. */}
      <View
        style={StyleSheet.absoluteFill}
        onLayout={gestures.onLayout}
        {...gestures.panHandlers}>
        <CameraPreviewView style={StyleSheet.absoluteFill} />
        {/* Masks the torn frames a camera switch produces. Over the preview,
            under the focus surface, and never over the overlay canvas. */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.flipVeil, {opacity: flipVeil}]}
        />
        {/* Tap-to-focus. A Pressable rather than the pan responder's release:
            the responder no longer claims the first touch (it would swallow the
            horizontal drags the Go Live pager needs), so the tap has to be
            handled by something that only ever wants taps. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={gestures.focusAtEvent}
          accessibilityLabel="Tap to focus"
        />
        {gestures.reticle && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.focusReticle,
              {
                left: gestures.reticle.x - 30,
                top: gestures.reticle.y - 30,
                opacity: gestures.reticleOpacity,
              },
            ]}
          />
        )}
      </View>

      {/* ── SCOREBOARD OVERLAY — positioned at the user-chosen anchor.
            Native compositing uses the same anchor (see setOverlayPosition
            effect above), so the burned-in stream and on-screen layout match. */}
      {overlayVisible && hasStack && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <OverlayStackCanvas
            stack={overlayStore.program}
            context={stackContext}
            width={frameW}
            orientation={streamOrientation}
            fillParent
            animated={false}
          />
        </View>
      )}
      {overlayVisible && !hasStack && isCommon && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <CommonOverlayLayer
            ref={scoreBoardRef}
            config={commonConfig}
            tick={commonTick}
            triggers={commonTriggers}
            width={frameW}
            fillParent
          />
        </View>
      )}
      {overlayVisible && !hasStack && !isCommon && (
        <View style={anchorStyle(overlayPosition, insets)} pointerEvents="none">
          <Scoreboard
            ref={scoreBoardRef}
            teamA={isCourtSwapped ? teamB : teamA}
            teamB={isCourtSwapped ? teamA : teamB}
            pointsA={isCourtSwapped ? display.pointsB : display.pointsA}
            pointsB={isCourtSwapped ? display.pointsA : display.pointsB}
            gamesA={isCourtSwapped ? score.gamesB : score.gamesA}
            gamesB={isCourtSwapped ? score.gamesA : score.gamesB}
            setsA={isCourtSwapped ? score.setsB : score.setsA}
            setsB={isCourtSwapped ? score.setsA : score.setsB}
            servingTeam={score.servingTeam ? (score.servingTeam === 'A' ? (isCourtSwapped ? 'B' : 'A') : (isCourtSwapped ? 'A' : 'B')) : null}
            {...sbBoardProps}
            width={Math.min(400, frameW - 24)}
          />
        </View>
      )}

      </View>

      {/* Critical-point / match-over badge — floats at the foot of the stage. */}
      {showScoring && (criticalPoint && !score.matchOver ? (
        <View style={styles.criticalFloat} pointerEvents="none">
          <View style={[styles.criticalBadge, criticalStyle(criticalPoint.type)]}>
            <Text style={styles.criticalBadgeText} numberOfLines={1}>
              {criticalLabel(criticalPoint, teamA, teamB, isRally)}
            </Text>
          </View>
        </View>
      ) : score.matchOver ? (
        <View style={styles.criticalFloat} pointerEvents="none">
          <View style={[styles.criticalBadge, styles.matchOverBadge]}>
            <Text style={styles.criticalBadgeText} numberOfLines={1}>
              MATCH · {(score.winner === 'A' ? teamA : teamB) || score.winner}
            </Text>
          </View>
        </View>
      ) : null)}

      {/* Scoring toast — controller-only, never burned into the stream. */}
      <ScoringToast event={lastEvent} teamA={teamA} teamB={teamB} rally={isRally} />

      {/* Live chat — operator-only feed over the stage (never burned in). */}
      {chatOpen ? <LiveChatFeed messages={chat.messages} status={chat.status} /> : null}

      <Reanimated.View
        pointerEvents={panelHidden ? 'box-none' : 'none'}
        style={[
          styles.panelReveal,
          streamOrientation === ORIENTATION.PORTRAIT && styles.panelRevealPortrait,
          {
            paddingRight: Math.max(insets.right, 10),
            paddingBottom: Math.max(insets.bottom, 10),
            paddingLeft: Math.max(insets.left, 10),
          },
          panelRevealStyle,
        ]}>
        {status === STREAM_STATUS.LIVE || status === STREAM_STATUS.CONNECTING ? (
          <TouchableOpacity
            style={styles.panelRevealStop}
            onPress={handleStop}
            disabled={status === STREAM_STATUS.CONNECTING}
            accessibilityRole="button"
            accessibilityLabel="End stream">
            {status === STREAM_STATUS.CONNECTING ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <StopIcon size={18} color="#F23B47" strokeWidth={2.5} />
            )}
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={togglePanel}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Show controls">
          {streamOrientation === ORIENTATION.PORTRAIT ? (
            <ChevronUpIcon size={18} color="#F4F2EE" />
          ) : (
            <ChevronLeftIcon size={18} color="#F4F2EE" />
          )}
        </TouchableOpacity>
      </Reanimated.View>
      </View>

      {/* ── RIGHT: control panel ──
           Every operator control lives here so the camera frame stays clean.
           A chevron on the header edge hides the whole tray so the shot can
           run full-bleed; undo/redo sit at the TOP of SCORE rather than as
           a second row of side buttons. The tray stays mounted so hide/show
           can slide it rather than snapping it out of the tree. */}
      <Reanimated.View
        style={[
          streamOrientation === ORIENTATION.PORTRAIT && styles.panelClipPortrait,
          panelClipStyle,
        ]}
        pointerEvents={panelHidden ? 'none' : 'auto'}>
      <Reanimated.View
        style={[
          styles.panel,
          streamOrientation === ORIENTATION.PORTRAIT && styles.panelPortrait,
          panelPad,
          panelInnerStyle,
        ]}>
        {/* Header: back + live status + hide */}
        <View style={styles.panelHeader}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Back to setup">
            <BackIcon size={19} color="#F4F2EE" />
          </TouchableOpacity>
          <StreamStatusIndicator
            status={status}
            duration={duration}
            bitrate={bitrate}
            thermalThrottle={thermalThrottle}
          />
          <TouchableOpacity
            onPress={togglePanel}
            style={styles.panelHideBtn}
            accessibilityRole="button"
            accessibilityLabel="Hide controls">
            {streamOrientation === ORIENTATION.PORTRAIT ? (
              <ChevronDownIcon size={18} color="#F4F2EE" />
            ) : (
              <ChevronRightIcon size={18} color="#F4F2EE" />
            )}
          </TouchableOpacity>
        </View>
        <Text style={styles.panelSport} numberOfLines={1}>{sportFormatLabel}</Text>

        {/* Console status row: mic level (live only — the meter event starts
            with the encoder) and battery. PRISM-style glanceables. */}
        <View style={styles.panelStatusRow}>
          <AudioLevelMeter horizontal />
          {liveStats ? (
            <View style={styles.panelBattery}>
              <EyeIcon size={14} color="#8A97A5" />
              <Text style={styles.panelBatteryText}>{liveStats.viewers}</Text>
              <HeartIcon size={13} color="#8A97A5" />
              <Text style={styles.panelBatteryText}>{liveStats.likes}</Text>
            </View>
          ) : null}
          {battery ? (
            <View style={styles.panelBattery}>
              <BatteryIcon
                size={14}
                color={
                  battery.charging ? '#3FB950' : battery.level <= 0.2 ? '#F23B47' : '#8A97A5'
                }
              />
              <Text style={styles.panelBatteryText}>
                {Math.round(battery.level * 100)}%
              </Text>
            </View>
          ) : null}
        </View>

        <ScrollView
          style={styles.panelScroll}
          contentContainerStyle={styles.panelScrollContent}
          showsVerticalScrollIndicator={false}>
          {/* Scoring, graphics triggers, or neither. A sport stream carrying no
              scoreboard gets no section at all rather than an empty heading. */}
          {isCommon ? (
            <View style={styles.panelSection}>
              <Text style={styles.panelLabel}>GRAPHICS</Text>
              {COMMON_OVERLAYS.filter(
                o => o.behaviour === 'triggered' && commonConfig?.[o.id]?.enabled,
              ).map(o => {
                const on = !!commonTriggers[o.id];
                return (
                  <TouchableOpacity
                    key={o.id}
                    onPress={() => setCommonTriggers(p => ({ ...p, [o.id]: !p[o.id] }))}
                    style={[styles.panelTrigger, on && styles.panelTriggerOn]}>
                    <Text style={styles.panelTriggerText} numberOfLines={1}>
                      {on ? `Hide ${o.name}` : `Show ${o.name}`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <Text style={styles.panelHint}>Timed graphics run automatically</Text>
            </View>
          ) : showScoring ? (
            <View style={styles.panelSection}>
              <View style={styles.panelScoreHead}>
                <Text style={styles.panelLabel}>SCORE</Text>
                <View style={styles.panelHistory}>
                  <TouchableOpacity
                    style={[styles.panelIconBtn, !canUndo && styles.hudMiniBtnDisabled]}
                    onPress={undo}
                    disabled={!canUndo}
                    accessibilityRole="button"
                    accessibilityLabel="Undo">
                    <UndoIcon size={16} color={canUndo ? '#F4F2EE' : '#566070'} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.panelIconBtn, !canRedo && styles.hudMiniBtnDisabled]}
                    onPress={redo}
                    disabled={!canRedo}
                    accessibilityRole="button"
                    accessibilityLabel="Redo">
                    <RedoIcon size={16} color={canRedo ? '#F4F2EE' : '#566070'} />
                  </TouchableOpacity>
                </View>
              </View>
              <HUDTeamControl {...teamHUDProps(leftTeam)} />
              <HUDTeamControl {...teamHUDProps(rightTeam)} />
            </View>
          ) : null}

          {/* Camera */}
          <View style={styles.panelSection}>
            <Text style={styles.panelLabel}>CAMERA</Text>
            <View style={styles.panelIconRow}>
              {camCaps && !camCaps.hasTorch ? null : (
                <TouchableOpacity
                  style={[styles.ctrlBtn, torchOn && styles.ctrlBtnActive]}
                  onPress={handleToggleFlash}
                  accessibilityRole="button"
                  accessibilityLabel="Toggle torch">
                  <FlashlightIcon size={18} color={torchOn ? '#0B0F14' : '#F4F2EE'} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.ctrlBtn, muted && styles.ctrlBtnDanger]}
                onPress={handleToggleMute}
                accessibilityRole="button"
                accessibilityLabel={muted ? 'Unmute' : 'Mute'}>
                {muted ? (
                  <MicOffIcon size={18} color="#F23B47" />
                ) : (
                  <MicIcon size={18} color="#F4F2EE" />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.ctrlBtn}
                onPress={handleSwitchCamera}
                accessibilityRole="button"
                accessibilityLabel="Switch camera">
                <SwitchCameraIcon size={18} color="#F4F2EE" />
              </TouchableOpacity>
            </View>
            <View style={styles.panelZoomRow}>
              {lensStops.map(factor => {
                const isSelected = Math.abs(zoomFactor - factor) < 0.1;
                return (
                  <TouchableOpacity
                    key={factor}
                    onPress={() => handleZoomPreset(factor)}
                    style={[styles.zoomBtn, isSelected && styles.zoomBtnActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`Zoom ${factor}x`}>
                    <Text style={[styles.zoomBtnText, isSelected && styles.zoomBtnTextActive]}>
                      {formatLens(factor)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                onPress={() => setProOpen(v => !v)}
                style={[styles.zoomBtn, proOpen && styles.zoomBtnActive]}
                accessibilityRole="button"
                accessibilityState={{expanded: proOpen}}
                accessibilityLabel="Manual camera controls">
                <Text style={[styles.zoomBtnText, proOpen && styles.zoomBtnTextActive]}>
                  PRO
                </Text>
              </TouchableOpacity>
            </View>
            {proOpen ? <CameraProStrip key={cameraGen} caps={camCaps} compact /> : null}
          </View>
        </ScrollView>

        {/* Footer: overlays · go live · more */}
        <View style={styles.panelFooter}>
          <View style={styles.panelFooterRow}>
            {hasStack ? (
              <TouchableOpacity
                style={styles.hudRoundBtn}
                onPress={() => setOverlayPanelOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Manage overlays">
                <LayersIcon size={18} color="#F4F2EE" />
                {overlayStore.dirty ? <View style={styles.hudDirtyDot} /> : null}
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={styles.hudRoundBtn}
              onPress={() => setMoreOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="More actions">
              <MoreIcon size={18} color="#F4F2EE" />
            </TouchableOpacity>
          </View>

          {canStart ? (
            <TouchableOpacity
              style={[styles.panelGoBtn, cameraStarting && styles.goBtnDisabled]}
              onPress={handleStart}
              disabled={cameraStarting}
              accessibilityRole="button"
              accessibilityLabel="Go live">
              <Animated.View
                style={[styles.goHalo, { opacity: goHaloOpacity, transform: [{ scale: goHaloScale }] }]}
              />
              <LiveIcon size={20} color="#fff" />
              <Text style={styles.panelGoText}>GO LIVE</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.panelGoBtn, styles.panelGoBtnStop]}
              onPress={handleStop}
              disabled={status === STREAM_STATUS.CONNECTING}
              accessibilityRole="button"
              accessibilityLabel="Stop stream">
              {status === STREAM_STATUS.CONNECTING ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <StopIcon size={18} color="#F23B47" strokeWidth={2.5} />
              )}
              <Text style={[styles.panelGoText, styles.panelGoTextStop]}>
                {status === STREAM_STATUS.CONNECTING ? 'CONNECTING' : 'END STREAM'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </Reanimated.View>
      </Reanimated.View>

      {/*
        Hidden ViewShot — captures scoreboard as PNG for native compositing.
        Positioned offscreen so it doesn't appear in the camera preview.
      */}
      <View style={styles.hiddenCapture} pointerEvents="none">
        <ViewShot
          ref={viewShotRef}
          options={{ format: 'png', quality: 1.0, result: 'base64' }}>
          {hasStack ? (
            <OverlayStackCanvas
              stack={overlayStore.program}
              context={stackContext}
              width={captureW}
              orientation={streamOrientation}
              animated={false}
            />
          ) : isCommon ? (
            <CommonOverlayLayer
              config={commonConfig}
              tick={commonTick}
              triggers={commonTriggers}
              width={960}
              animated={false}
            />
          ) : (
          <Scoreboard
            animated={false}
            teamA={isCourtSwapped ? teamB : teamA}
            teamB={isCourtSwapped ? teamA : teamB}
            pointsA={isCourtSwapped ? display.pointsB : display.pointsA}
            pointsB={isCourtSwapped ? display.pointsA : display.pointsB}
            gamesA={isCourtSwapped ? score.gamesB : score.gamesA}
            gamesB={isCourtSwapped ? score.gamesA : score.gamesB}
            setsA={isCourtSwapped ? score.setsB : score.setsA}
            setsB={isCourtSwapped ? score.setsA : score.setsB}
            servingTeam={score.servingTeam ? (score.servingTeam === 'A' ? (isCourtSwapped ? 'B' : 'A') : (isCourtSwapped ? 'A' : 'B')) : null}
            {...sbBoardProps}
            width={720}
          />
          )}
        </ViewShot>
      </View>

      {/* ── More Actions sheet ── */}
      <MoreActionsSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        overlayVisible={overlayVisible}
        onToggleOverlay={() => {
          const next = !overlayVisible;
          setOverlayVisible(next);
          StreamingBridge.setOverlayVisible(next);
        }}
        isCourtSwapped={isCourtSwapped}
        onToggleSwapSides={() => {
          setIsCourtSwapped(prev => !prev);
        }}
        onResetScore={() => {
          setMoreOpen(false);
          handleResetScore();
        }}
        showScoring={showScoring}
        servingName={(score.servingTeam === 'B' ? teamB : teamA) || `Team ${score.servingTeam}`}
        onSwitchServer={() => {
          switchServer();
          setMoreOpen(false);
        }}
        onEditScore={() => {
          setMoreOpen(false);
          setEditScoreOpen(true);
        }}
        onEditPlayers={() => {
          setMoreOpen(false);
          setEditPlayersOpen(true);
        }}
        watchUrl={watchUrl}
        canShare={status === STREAM_STATUS.LIVE && !!watchUrl}
        onShare={() => {
          setMoreOpen(false);
          handleShareWatchUrl();
        }}
        showFlags={!isCommon}
        teamA={teamA}
        teamB={teamB}
        flagA={flagA}
        flagB={flagB}
        onEditFlag={side => {
          setMoreOpen(false);
          setFlagPicker(side);
        }}
        showChat={chatSupported}
        chatOpen={chatOpen}
        onToggleChat={() => {
          setChatOpen(v => !v);
          setMoreOpen(false);
        }}
        notice={onAirNotice}
        showNotice={showNotice}
        noticeOptions={noticeOptions}
        manualNotice={manualNotice}
        onPickNotice={setManualNotice}
        noticeMuted={noticeMuted}
        onToggleNoticeMute={() => setNoticeMuted(v => !v)}
      />

      {/* Rename players mid-broadcast — updates the burned-in overlay, the
          HUD, the saved match and the source template without touching the
          encoder. */}
      <EditPlayersSheet
        visible={editPlayersOpen}
        onClose={() => setEditPlayersOpen(false)}
        teamA={teamA}
        teamB={teamB}
        onSave={handleSavePlayers}
      />

      {/* Manual score correction / quick-set states. Applies via the hook's
          applyState, so a wrong edit is one Undo away. */}
      <ManualScoreSheet
        visible={editScoreOpen}
        onClose={() => setEditScoreOpen(false)}
        sport={sport ?? 'padel'}
        teamA={teamA}
        teamB={teamB}
        state={score}
        config={manualConfig}
        onApply={applyState}
      />

      {/* Team flag picker (Media Library, category 'flag') — live editing. */}
      <MediaPickerSheet
        visible={flagPicker !== null}
        onClose={() => setFlagPicker(null)}
        category="flag"
        title={`${flagPicker === 'B' ? teamB || 'Team B' : teamA || 'Team A'} Flag`}
        selectedUrl={flagPicker === 'B' ? flagB : flagA}
        onSelect={onPickFlag}
      />

      {/* ── Live Overlay Manager (stack mode) ──
           Slide-in panel: edit the overlay stack in PREVIEW, then TAKE to push
           it to PROGRAM (the live feed). Scoring stays instant via the sidebar;
           only structural/content edits stage behind TAKE.
           Unmounted while closed: a hidden Modal still holds OverlayManager
           (a third SVG copy of the stack plus the catalog sheet) for the
           life of the broadcast. */}
      {hasStack && overlayPanelOpen ? (
        <Modal
          visible={overlayPanelOpen}
          transparent
          animationType="slide"
          onRequestClose={closeOverlayPanel}
          supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
          <View
            style={[
              overlayPanelStyles.root,
              streamOrientation === ORIENTATION.PORTRAIT && overlayPanelStyles.rootPortrait,
            ]}>
            <TouchableOpacity
              activeOpacity={1}
              style={overlayPanelStyles.backdrop}
              onPress={closeOverlayPanel}
            />
            <FrostedPanel
              tone="dark"
              style={[
                overlayPanelStyles.panel,
                streamOrientation === ORIENTATION.PORTRAIT
                  ? {
                      paddingLeft: insets.left + 16,
                      paddingRight: insets.right + 16,
                      paddingBottom: Math.max(insets.bottom, 12),
                    }
                  : { paddingRight: insets.right + 12 },
                streamOrientation === ORIENTATION.PORTRAIT && overlayPanelStyles.panelPortrait,
              ]}>
              <View style={overlayPanelStyles.header}>
                <Text style={overlayPanelStyles.title}>OVERLAYS</Text>
                <TouchableOpacity onPress={closeOverlayPanel}>
                  <Text style={overlayPanelStyles.done}>Done</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                scrollEnabled={!overlayPanelDragging}>
                <OverlayManager
                  overlay={overlayStore}
                  sport={sport}
                  onAddPress={() => setOverlayLibraryOpen(true)}
                  previewContext={stackContext}
                  // Narrower in portrait so the 9:16 preview doesn't grow taller
                  // than the sheet that holds it.
                  previewWidth={streamOrientation === ORIENTATION.PORTRAIT ? 150 : 300}
                  previewOrientation={streamOrientation}
                  onDragActiveChange={setOverlayPanelDragging}
                />
              </ScrollView>
            </FrostedPanel>

            {/* Nested INSIDE the panel modal on purpose: iOS won't present a
                second Modal above an already-visible one unless it lives in the
                first modal's view tree. As a sibling it silently no-ops, which
                is why "+ Add" appeared to do nothing. */}
            <OverlayLibrarySheet
              visible={overlayLibraryOpen}
              onClose={() => setOverlayLibraryOpen(false)}
              sport={sport}
              addedIds={overlayStore.stack.map(o => o.catalogId)}
              // Keep the library open so the user can add several overlays in
              // one go; they dismiss it themselves via Done. The per-tile
              // "Added" pill confirms each add.
              onAdd={id => overlayStore.addOverlay(id)}
              onRemove={id => overlayStore.removeByCatalogId(id)}
            />
          </View>
        </Modal>
      ) : null}

      {/* Error Banner — sits above the score HUD, clear of the right cluster. */}
      {error && (
        <View
          style={[
            styles.errorBanner,
            // Landscape: above the score HUD, clear of the right cluster.
            // Portrait: over the camera stage instead. Those bottom/right
            // offsets exist to dodge landscape furniture that isn't there in
            // portrait, where they instead drop the banner straight onto the
            // CAMERA row. Pinning it to the stage also puts a camera error
            // where the camera is.
            streamOrientation === ORIENTATION.PORTRAIT
              ? {
                  left: insets.left + 12,
                  right: insets.right + 12,
                  top: insets.top + 12,
                }
              : {
                  left: insets.left + 12,
                  right: insets.right + 96,
                  bottom: HUD_H + insets.bottom + 14,
                },
          ]}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Camera warmup placeholder — top-level overlay so it's centered above
          every other layer (top bar, sidebar) and re-centers cleanly across the
          portrait→landscape rotation when entering this screen. */}
      {cameraStarting && !streamEnded && (
        <View style={styles.cameraLoading} pointerEvents="none">
          <ActivityIndicator size="large" color="#fff" />
          <Text style={styles.cameraLoadingText}>Starting camera…</Text>
          <Text style={styles.cameraPhaseText}>
            {cameraPhase === 'mounting'
              ? 'Preparing screen'
              : cameraPhase === 'permissions'
              ? 'Checking camera access'
              : cameraPhase === 'preview'
              ? 'Opening the capture session'
              : 'Almost there'}
          </Text>
        </View>
      )}

      {/* Camera never came up. An error with two exits beats a spinner with
          none — retry re-runs the whole preview path, back returns to the
          viewfinder with the session released. */}
      {cameraFailed && !cameraStarting && !streamEnded && (
        <View style={styles.cameraLoading}>
          <Text style={styles.cameraLoadingText}>Camera didn't start</Text>
          <Text style={styles.cameraFailedBody}>
            The camera did not come up in time (stalled at: {cameraPhase}). This
            usually clears on a retry.
          </Text>
          <View style={styles.cameraFailedRow}>
            <TouchableOpacity
              style={styles.cameraFailedBtn}
              accessibilityRole="button"
              onPress={() => {
                setCameraFailed(false);
                setCameraStarting(true);
                startCamera('retry');
              }}>
              <Text style={styles.cameraFailedBtnText}>Retry</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.cameraFailedBtn, styles.cameraFailedBtnGhost]}
              accessibilityRole="button"
              onPress={() => navigation.goBack()}>
              <Text style={styles.cameraFailedBtnText}>Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Reconnect lifecycle: reconnecting → connected / failed-to-connect. */}
      <ReconnectNotice
        status={status}
        reconnectAttempt={reconnectAttempt}
        reconnectMax={reconnectMax}
        connectionResult={connectionResult}
        onRetry={reconnectNow}
        onStop={handleStop}
      />

      {/* ── Stream Ended ─────────────────────────────────────────────────
          A BROADCAST SUMMARY, not a dialog. What it replaced was a centred
          column — a big red stop ring, wide-tracked caps, a floating "0 views
          0 likes" line and two buttons — on a flat 95% wash. Three things were
          wrong with it:

          · it threw away the only thing this app knows that a generic streaming
            tool does not: THE MATCH. A padel operator who just finished a game
            wants the final score, and it was nowhere on the screen;
          · that column left two thirds of a LANDSCAPE frame empty, which is the
            shape this screen is locked to;
          · the wash hid the last frame completely, so the moment read as an
            error state rather than the end of a broadcast.

          Now: a wide frosted card over the frozen frame — you can still see what
          you shot — leading with the result, then the numbers, then the actions
          in priority order. */}
      {streamEnded && (
        <View style={styles.endedOverlay}>
          <FrostedPanel tone="dark" style={styles.endedCard}>
            {/* Status + where it went. The destination is stated because a
                broadcast that just finished is about to be shared, and the
                first question is "where do I find it". */}
            <View style={styles.endedHead}>
              <View style={styles.endedStatusPill}>
                <View style={styles.endedStatusDot} />
                <Text style={styles.endedStatusText}>ENDED</Text>
              </View>
              {platform ? (
                <View style={styles.endedDest}>
                  <PlatformGlyph id={platform} size={15} />
                  <Text style={styles.endedDestText} numberOfLines={1}>
                    {PLATFORMS.find(pl => pl.id === platform)?.label ?? platform}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* THE RESULT — the hero of the card for a sport stream. A common
                stream has no score, so it leads with what it does have. */}
            {isCommon ? (
              <Text style={styles.endedCommonTitle} numberOfLines={2}>
                {broadcastTitle || 'Broadcast finished'}
              </Text>
            ) : (
              <View style={styles.endedScore}>
                <View style={styles.endedTeam}>
                  <Text style={styles.endedTeamName} numberOfLines={1}>
                    {teamA || 'Team A'}
                  </Text>
                </View>
                <View style={styles.endedScoreMid}>
                  <Text style={styles.endedScoreValue}>
                    {score.setsA} <Text style={styles.endedScoreDash}>–</Text> {score.setsB}
                  </Text>
                  <Text style={styles.endedScoreMeta} numberOfLines={1}>
                    {sportMeta.label}
                    {score.matchOver && score.winner
                      ? ` · ${(score.winner === 'A' ? teamA : teamB) || `Team ${score.winner}`} won`
                      : ' · Final'}
                  </Text>
                </View>
                <View style={styles.endedTeam}>
                  <Text style={[styles.endedTeamName, styles.endedTeamNameRight]} numberOfLines={1}>
                    {teamB || 'Team B'}
                  </Text>
                </View>
              </View>
            )}

            {/* The numbers, as a strip of value-over-label pairs rather than a
                run-on line. Views and likes only when the platform reported
                them — a hard "0 views" on a stream that never had a counter is
                a worse answer than no answer. */}
            <View style={styles.endedStats}>
              <EndedStat value={formatDuration(finalDuration || 0)} label="Duration" />
              {liveStats ? (
                <>
                  <View style={styles.endedStatRule} />
                  <EndedStat value={String(liveStats.views)} label="Peak viewers" />
                  <View style={styles.endedStatRule} />
                  <EndedStat value={String(liveStats.likes)} label="Likes" />
                </>
              ) : null}
            </View>

            {/* Actions in priority order, left to right: go again, hand it to
                someone, look at it, leave. Only the first is filled — four
                equal buttons is four decisions. */}
            <View style={styles.endedActions}>
              <TouchableOpacity
                style={styles.endedPrimary}
                onPress={handleStreamAgain}
                accessibilityRole="button"
                accessibilityLabel="Stream again">
                <LiveIcon size={17} color="#fff" />
                <Text style={styles.endedPrimaryText}>STREAM AGAIN</Text>
              </TouchableOpacity>

              {watchUrl ? (
                <>
                  <TouchableOpacity
                    style={styles.endedGhost}
                    onPress={handleShareWatchUrl}
                    accessibilityRole="button"
                    accessibilityLabel="Share the watch link">
                    <ShareIcon size={16} color="#F4F2EE" />
                    <Text style={styles.endedGhostText}>Share</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.endedGhost}
                    onPress={() => Linking.openURL(watchUrl).catch(() => {})}
                    accessibilityRole="button"
                    accessibilityLabel="Open the broadcast">
                    <GlobeIcon size={16} color="#F4F2EE" />
                    <Text style={styles.endedGhostText}>Watch</Text>
                  </TouchableOpacity>
                </>
              ) : null}

              <View style={styles.endedActionsSpacer} />
              <TouchableOpacity
                style={styles.endedQuit}
                onPress={() => navigation.goBack()}
                accessibilityRole="button"
                accessibilityLabel="Back to setup">
                <Text style={styles.endedQuitText}>Back to setup</Text>
              </TouchableOpacity>
            </View>
          </FrostedPanel>
        </View>
      )}

      {/* 3-2-1 go-live countdown — blocks the screen briefly before publish.
          Carries the orientation reminder as its caption (the old separate
          notice phase cost 1.2s of pure wait). */}
      {countdown != null && (
        <View style={styles.countdownOverlay}>
          <View style={styles.countdownRing}>
            <Text style={styles.countdownText}>{countdown}</Text>
          </View>
          <Text style={styles.countdownCaption}>
            {streamOrientation === ORIENTATION.PORTRAIT
              ? 'Going live in portrait 9:16'
              : 'Going live in 16:9 — hold your phone sideways'}
          </Text>
        </View>
      )}

      {/* "Ending live broadcast…" spinner during teardown (PRISM 3309/3325). */}
      {ending && (
        <View style={styles.endingOverlay} pointerEvents="auto">
          <ActivityIndicator size="large" color="#fff" />
          <Text style={styles.endingText}>Ending live broadcast…</Text>
        </View>
      )}

      {/* Ingest preparation failed (pipelined go-live): the YouTube/Twitch
          round trips behind the ceremony came back with an error. There is
          nothing to retry from here — the destination choices live on the
          viewfinder — so the single action is back. */}
      {ingestError && !streamEnded && !ending ? (
        <View style={styles.errorOverlay}>
          <View style={styles.errorIconWrap}>
            <WifiOffIcon size={28} color="#F23B47" />
          </View>
          <Text style={styles.errorTitle}>Couldn't prepare the broadcast</Text>
          <Text style={styles.errorMessage}>{ingestError}</Text>
          <View style={styles.endedActions}>
            <TouchableOpacity
              style={[styles.endedBtn, styles.endedBtnSecondary]}
              onPress={() => navigation.goBack()}>
              <BackIcon size={16} color="#F4F2EE" />
              <Text style={styles.endedBtnText}>BACK TO SETUP</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Friendly retry when the broadcast was rejected (bad key / account). */}
      {fatalError && !streamEnded && !ending ? (
        <View style={styles.errorOverlay}>
          <View style={styles.errorIconWrap}>
            <WifiOffIcon size={28} color="#F23B47" />
          </View>
          <Text style={styles.errorTitle}>Couldn't go live</Text>
          <Text style={styles.errorMessage}>{fatalError}</Text>
          <View style={styles.endedActions}>
            <TouchableOpacity style={styles.endedBtn} onPress={handleStart}>
              <LiveIcon size={16} color="#fff" />
              <Text style={styles.endedBtnText}>TRY AGAIN</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.endedBtn, styles.endedBtnSecondary]}
              onPress={() => navigation.goBack()}>
              <BackIcon size={16} color="#F4F2EE" />
              <Text style={styles.endedBtnText}>BACK TO SETUP</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

// One figure from the broadcast summary: the value, then what it is. Stacked
// rather than inline ("0m 31s Duration · 0 Peak viewers") because these are
// SCANNED — the eye wants the numbers on one line and the words out of the way.
function EndedStat({value, label}) {
  return (
    <View style={styles.endedStat}>
      <Text style={styles.endedStatValue}>{value}</Text>
      <Text style={styles.endedStatLabel}>{label}</Text>
    </View>
  );
}

// MM:SS match clock for overlay boards (minutes padded to 2; grows past 60).
function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// One team's scoring control: a card with the team FRAMED BY its two buttons.
//
//   ┌────────────────────────────────────────────┐
//   │ │  ○     ● PLAYER A       40      ○       │
//   │ │ (−)      G 3 · S 1             (+)      │
//   │ │                                         │
//   └────────────────────────────────────────────┘
//     ↑ serve rail
//
// The previous arrangement ran [+][−][name][point] left to right, which read as
// two buttons and then some text rather than as one team's control, and put the
// two opposite actions side by side where a mis-tap costs a point. Splitting
// them to the outer edges makes the row unambiguous — everything between the
// buttons IS the team they act on — and gives each a clear margin of error.
//
// Both buttons wear the team tint — they are one team's two controls, so a
// ghosted "−" beside a solid "+" read as a button plus some chrome. They are
// equal circles (Apple's 44pt target) rather than a wide rectangle next to a
// narrower one: hierarchy is already carried by LEFT vs RIGHT, and mismatched
// rounded-rects read as two different controls instead of a pair.
function HUDTeamControl({ label, point, meta, tint, serving, disabled, onPress, onMinus, minusDisabled }) {
  // Pop the point value whenever it changes so a scored point is visible.
  const pop = useRef(new Animated.Value(0)).current;
  const prevPoint = useRef(point);
  useEffect(() => {
    if (prevPoint.current === point) return;
    prevPoint.current = point;
    pop.setValue(0);
    Animated.sequence([
      Animated.timing(pop, { toValue: 1, duration: 110, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 0, useNativeDriver: true, speed: 12, bounciness: 14 }),
    ]).start();
  }, [point, pop]);
  const pointScale = pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.28] });

  return (
    <View style={[hudStyles.card, serving && hudStyles.cardServing]}>
      {/* Serve rail. A left edge rather than another badge: it marks the whole
          row at a glance without competing with the score for attention. */}
      <View
        style={[hudStyles.rail, serving && { backgroundColor: tint }]}
        pointerEvents="none"
      />

      <TouchableOpacity
        activeOpacity={0.8}
        style={[
          hudStyles.minusBtn,
          { backgroundColor: tint },
          minusDisabled && hudStyles.btnDisabled,
        ]}
        onPress={onMinus}
        disabled={minusDisabled}
        accessibilityRole="button"
        accessibilityLabel={`Remove last point from ${label}`}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 4 }}>
        <MinusIcon size={18} color="#fff" strokeWidth={2.6} />
      </TouchableOpacity>

      <View style={hudStyles.info}>
        <View style={hudStyles.nameRow}>
          {serving ? <View style={[hudStyles.serveDot, { backgroundColor: tint }]} /> : null}
          <Text style={hudStyles.name} numberOfLines={1}>{label}</Text>
        </View>
        <Text style={hudStyles.meta} numberOfLines={1}>{meta}</Text>
      </View>

      {/* The live point sits directly beside "+", so the number that changes is
          next to the button that changes it. */}
      <Animated.Text
        style={[hudStyles.point, { transform: [{ scale: pointScale }] }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.55}>
        {String(point)}
      </Animated.Text>

      <TouchableOpacity
        activeOpacity={0.8}
        style={[
          hudStyles.plusBtn,
          { backgroundColor: tint },
          disabled && hudStyles.btnDisabled,
        ]}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Add point to ${label}`}>
        <PlusIcon size={18} color="#fff" strokeWidth={2.6} />
      </TouchableOpacity>
    </View>
  );
}

// Slide-up modal sheet for less-frequent actions (overlay toggle, reset,
// share). Backdrop dismisses. `supportedOrientations` lists every orientation
// the host screen allows — and StreamScreen is NO LONGER landscape-only: it
// locks to the stream's own orientation, so portrait must be listed too or the
// sheet silently fails to present in a portrait broadcast.
function MoreActionsSheet({ visible, onClose, overlayVisible, onToggleOverlay, isCourtSwapped, onToggleSwapSides, onResetScore, canShare, onShare, showFlags, teamA, teamB, flagA, flagB, onEditFlag, showScoring, servingName, onSwitchServer, onEditScore, onEditPlayers, showChat, chatOpen, onToggleChat, notice, showNotice, noticeOptions, manualNotice, onPickNotice, noticeMuted, onToggleNoticeMute }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <TouchableOpacity activeOpacity={1} style={sheetStyles.backdrop} onPress={onClose}>
        <FrostedPanel
          tone="dark"
          style={[
            sheetStyles.sheet,
            {
              paddingBottom: Math.max(18, insets.bottom + 8),
              paddingHorizontal: Math.max(20, insets.left + 8),
            }
          ]}
          onPress={() => { }}>
          <View style={sheetStyles.grip} />
          <Text style={sheetStyles.title}>More actions</Text>

          {/* Rows scroll — in landscape the full list is taller than the
              screen, and a fixed sheet was clipping the top options. Cancel
              stays pinned below the scroll area. */}
          <ScrollView
            style={sheetStyles.scroll}
            contentContainerStyle={sheetStyles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}>
          <SheetRow
            icon={overlayVisible ? <EyeIcon size={18} color="#fff" /> : <EyeOffIcon size={18} color="#fff" />}
            label={overlayVisible ? 'Hide overlay from stream' : 'Show overlay on stream'}
            sub={overlayVisible ? 'Viewers will see the bare camera feed' : 'Restore the burned-in scoreboard'}
            onPress={onToggleOverlay}
          />

          <SheetRow
            icon={<SwapIcon size={18} color="#fff" />}
            label="Swap court sides"
            sub={isCourtSwapped ? 'Swapped: Team B is left/top' : 'Standard: Team A is left/top'}
            onPress={() => {
              onToggleSwapSides();
              onClose();
            }}
          />

          {showChat ? (
            <SheetRow
              icon={<MegaphoneIcon size={18} color="#fff" />}
              label={chatOpen ? 'Hide live chat' : 'Show live chat'}
              sub={chatOpen ? 'Remove the chat feed from your screen' : 'See viewer messages on your screen (not on stream)'}
              onPress={onToggleChat}
            />
          ) : null}

          {showScoring ? (
            <>
              <SheetRow
                icon={<EditIcon size={18} color="#fff" />}
                label="Edit players"
                sub={`${teamA || 'Team A'} vs ${teamB || 'Team B'} — rename without ending the stream`}
                onPress={onEditPlayers}
              />
              <SheetRow
                icon={<EditIcon size={18} color="#fff" />}
                label="Edit score"
                sub="Correct sets, games or points manually"
                onPress={onEditScore}
              />
              <SheetRow
                icon={<RepeatIcon size={18} color="#fff" />}
                label="Switch server"
                sub={`Serving now: ${servingName}`}
                onPress={onSwitchServer}
              />
              {/* On-air banner. The match drives it automatically; these push a
                  fixed one instead, the way the web remotes' Tiebreak and
                  Match Point buttons do. */}
              <SheetRow
                icon={<EyeIcon size={18} color="#fff" />}
                label={noticeMuted ? 'Banner off air' : 'Banner on air'}
                sub={
                  noticeMuted
                    ? 'Nothing is shown to viewers'
                    : showNotice
                      ? `Showing: ${notice}`
                      : 'Nothing to announce right now'
                }
                onPress={onToggleNoticeMute}
              />
              {!noticeMuted ? (
                <View style={sheetStyles.noticeRow}>
                  {(noticeOptions || []).map(text => (
                    <TouchableOpacity
                      key={text}
                      accessibilityRole="button"
                      accessibilityState={{selected: manualNotice === text}}
                      onPress={() => onPickNotice(manualNotice === text ? null : text)}
                      style={[
                        sheetStyles.noticeChip,
                        manualNotice === text && sheetStyles.noticeChipOn,
                      ]}>
                      <Text
                        style={[
                          sheetStyles.noticeChipText,
                          manualNotice === text && sheetStyles.noticeChipTextOn,
                        ]}>
                        {text}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}

          {showFlags ? (
            <>
              <SheetRow
                icon={<FlagPreview flag={flagA} />}
                label={`${teamA || 'Team A'} flag`}
                sub={flagA ? 'Tap to replace the flag on the scoreboard' : 'Choose a flag for the scoreboard'}
                onPress={() => onEditFlag('A')}
              />
              <SheetRow
                icon={<FlagPreview flag={flagB} />}
                label={`${teamB || 'Team B'} flag`}
                sub={flagB ? 'Tap to replace the flag on the scoreboard' : 'Choose a flag for the scoreboard'}
                onPress={() => onEditFlag('B')}
              />
            </>
          ) : null}

          {canShare ? (
            <SheetRow
              icon={<ShareIcon size={18} color="#fff" />}
              label="Share watch link"
              sub="Send the public viewing URL"
              onPress={onShare}
            />
          ) : null}

          {/* Reset belongs with the other scoring rows — there is nothing to
              zero on a stream that carries no scoreboard. */}
          {showScoring ? (
            <SheetRow
              icon={<ResetIcon size={18} color="#EF5350" />}
              label="Reset score"
              sub="Zeros the score, keeps team names"
              danger
              onPress={onResetScore}
            />
          ) : null}
          </ScrollView>

          <TouchableOpacity style={sheetStyles.cancel} onPress={onClose}>
            <Text style={sheetStyles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </FrostedPanel>
      </TouchableOpacity>
    </Modal>
  );
}

// Rename players mid-broadcast. Local drafts commit on Save only, so a
// half-typed name never reaches the burned-in overlay.
function EditPlayersSheet({ visible, onClose, teamA, teamB, onSave }) {
  const insets = useSafeAreaInsets();
  const [a, setA] = useState(teamA || '');
  const [b, setB] = useState(teamB || '');
  useEffect(() => {
    if (visible) {
      setA(teamA || '');
      setB(teamB || '');
    }
  }, [visible, teamA, teamB]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <TouchableOpacity activeOpacity={1} style={sheetStyles.backdrop} onPress={onClose}>
        <FrostedPanel
          tone="dark"
          style={[
            sheetStyles.sheet,
            {
              paddingBottom: Math.max(18, insets.bottom + 8),
              paddingHorizontal: Math.max(20, insets.left + 8),
            },
          ]}
          onPress={() => {}}>
          <View style={sheetStyles.grip} />
          <Text style={sheetStyles.title}>Edit players</Text>
          <Text style={sheetStyles.inputLabel}>PLAYER / TEAM A</Text>
          <TextInput
            value={a}
            onChangeText={setA}
            placeholder="Team A"
            placeholderTextColor="#5C6773"
            maxLength={18}
            returnKeyType="next"
            style={sheetStyles.input}
          />
          <Text style={sheetStyles.inputLabel}>PLAYER / TEAM B</Text>
          <TextInput
            value={b}
            onChangeText={setB}
            placeholder="Team B"
            placeholderTextColor="#5C6773"
            maxLength={18}
            returnKeyType="done"
            onSubmitEditing={() => onSave(a.trim(), b.trim())}
            style={sheetStyles.input}
          />
          <TouchableOpacity
            style={sheetStyles.saveBtn}
            onPress={() => onSave(a.trim(), b.trim())}
            accessibilityRole="button">
            <Text style={sheetStyles.saveBtnText}>Save</Text>
          </TouchableOpacity>
          <TouchableOpacity style={sheetStyles.cancel} onPress={onClose}>
            <Text style={sheetStyles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </FrostedPanel>
      </TouchableOpacity>
    </Modal>
  );
}

// Small flag thumbnail for the More-actions flag rows: image url, emoji glyph,
// or a dash placeholder when unset.
function FlagPreview({ flag }) {
  const isImage = typeof flag === 'string' && /^https?:\/\//.test(flag);
  if (isImage) {
    return <Image source={{ uri: flag }} style={sheetStyles.flagPreviewImg} resizeMode="cover" />;
  }
  return <Text style={sheetStyles.flagPreviewText}>{flag || '—'}</Text>;
}

function SheetRow({ icon, label, sub, danger, onPress }) {
  return (
    <TouchableOpacity activeOpacity={0.75} style={sheetStyles.row} onPress={onPress}>
      <View style={[sheetStyles.rowIcon, danger && sheetStyles.rowIconDanger]}>
        {icon}
      </View>
      <View style={sheetStyles.rowText}>
        <Text style={[sheetStyles.rowLabel, danger && sheetStyles.rowLabelDanger]}>{label}</Text>
        <Text style={sheetStyles.rowSub} numberOfLines={1}>{sub}</Text>
      </View>
    </TouchableOpacity>
  );
}

const hudStyles = StyleSheet.create({
  // One team's control: "−" and "+" at the outer edges with the team between
  // them. A surface rather than a bare row, so two of these stacked read as two
  // separate teams instead of four loose buttons.
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    // Symmetric now that both ends hold a real button. The gutter is what
    // leaves the 3pt serve rail visible beside the "−".
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    overflow: 'hidden',
  },
  cardServing: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.16)',
  },
  rail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: 'transparent',
  },
  // Both buttons carry the TEAM TINT — they are the same team's two controls,
  // one at each end of its row. Equal 44pt circles, Apple's minimum target:
  // a rounded rectangle next to a narrower one read as two different controls
  // instead of a pair, and LEFT vs RIGHT already carries which is which.
  plusBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  minusBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.35 },
  info: { flex: 1, gap: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  serveDot: { width: 6, height: 6, borderRadius: 3 },
  name: {
    color: '#F4F2EE',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  meta: { color: '#8A929C', fontSize: 10, fontWeight: '700', letterSpacing: 0.2 },
  // adjustsFontSizeToFit so a wide value ("AD", a tiebreak's two digits) shrinks
  // instead of overflowing the fixed slot.
  point: {
    color: '#F4F2EE',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
    minWidth: 42,
    textAlign: 'center',
  },
});

const sheetStyles = StyleSheet.create({
  // Manual notice chips (live screen keeps its own fixed dark palette).
  noticeRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8},
  noticeChip: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 13,
  },
  noticeChipOn: {backgroundColor: '#1C7ED6', borderColor: '#1C7ED6'},
  noticeChipText: {color: '#C5CFD9', fontSize: 13, fontWeight: '600'},
  noticeChipTextOn: {color: '#fff'},
  // Backdrop covers the camera so the dimmed look reads as "modal".
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  flagPreviewImg: {width: 26, height: 18, borderRadius: 3},
  flagPreviewText: {fontSize: 18, color: '#F4F2EE'},
  sheet: {
    // No backgroundColor: <FrostedPanel tone="dark"> supplies the surface, so
    // the camera feed reads faintly through the sheet instead of being cut off
    // by a solid plate.
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingTop: 8,
    paddingBottom: 18,
    gap: 8,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 540,
    // Landscape: the full option list is taller than the screen — cap the
    // sheet and let the rows scroll (see ScrollView in the sheet body).
    maxHeight: '94%',
  },
  // flexShrink lets the row list give way to the pinned title + Cancel when
  // the sheet hits maxHeight; flexGrow 0 keeps short lists hugging the bottom.
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { gap: 8 },
  // Edit-players inputs — kept in the live screen's hand-held dark palette.
  inputLabel: {
    color: '#8A97A5',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 4,
  },
  input: {
    color: '#F4F2EE',
    fontSize: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  saveBtn: {
    backgroundColor: '#4DABF7',
    borderRadius: 12,
    alignItems: 'center',
    paddingVertical: 13,
    marginTop: 6,
  },
  saveBtnText: {color: '#0B0E13', fontSize: 15, fontWeight: '700'},
  grip: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3A4654',
    marginBottom: 6,
  },
  title: {
    color: '#F4F2EE',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconDanger: { backgroundColor: 'rgba(239,68,68,0.18)' },
  rowText: { flex: 1, gap: 1 },
  rowLabel: { color: '#F4F2EE', fontSize: 14, fontWeight: '600' },
  rowLabelDanger: { color: '#EF4444' },
  rowSub: { color: '#8A97A5', fontSize: 11 },
  cancel: {
    marginTop: 6,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
  },
  cancelText: { color: '#F4F2EE', fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
});

// Live overlay-manager panel — slides in from the right over the dark feed.
// Themed surfaces would clash with the intentionally-dark live screen, so this
// uses fixed dark chrome (the OverlayManager content inside is theme-aware).
const overlayPanelStyles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  // Portrait: stack so the panel lands at the BOTTOM instead of the right edge.
  // A 360pt side drawer on a ~390pt-wide phone covers almost the whole screen
  // and hides the feed it is editing; a bottom sheet is also where the thumb
  // already is. Column + the backdrop's flex:1 pushes the panel down.
  rootPortrait: { flexDirection: 'column' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: {
    width: 360,
    maxWidth: '85%',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  // Bottom sheet: full width, capped so the operator keeps sight of the feed,
  // with the divider and the rounded corners moved to the top edge to match the
  // direction it now slides in from.
  panelPortrait: {
    width: '100%',
    maxWidth: '100%',
    maxHeight: '78%',
    borderLeftWidth: 0,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { color: '#F4F2EE', fontSize: 13, fontWeight: '700', letterSpacing: 0.6 },
  done: { color: '#4DABF7', fontSize: 15, fontWeight: '600' },
});

// Critical-point badge formatters. Match point is colour-coded red (highest
// stakes), set point orange, break point grey-blue. Rally-point sports have
// no sets — the engine's 'setPoint' means "one point from winning the game".
function criticalLabel(cp, teamA, teamB, isRally) {
  // Golden/star points are two-sided (either team wins the game on it), so
  // they carry no team and read as a bare banner.
  if (cp.type === 'goldenPoint') return 'GOLDEN POINT';
  if (cp.type === 'starPoint') return 'STAR POINT';
  const name = (cp.team === 'A' ? teamA : teamB) || `Team ${cp.team}`;
  const label =
    cp.type === 'matchPoint' ? 'MATCH POINT' :
      cp.type === 'setPoint' ? (isRally ? 'GAME POINT' : 'SET POINT') :
        'BREAK POINT';
  return `${label} · ${name}`;
}

function criticalStyle(type) {
  if (type === 'matchPoint') return { backgroundColor: '#EF4444' }; // danger — highest stakes
  if (type === 'setPoint') return { backgroundColor: '#F59E0B' }; // amber
  if (type === 'goldenPoint' || type === 'starPoint') return { backgroundColor: '#C79A2E' }; // gold
  return { backgroundColor: '#1565B0' };                            // steel — break point
}

const styles = StyleSheet.create({
  // Split console: camera stage on the left, controls on the right. Nothing
  // in the panel overlaps the feed, so the operator always sees a clean frame.
  root: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#0B0E13',
  },
  // Portrait: stack instead of split. The stage keeps flex:1 so the 9:16
  // preview takes the full width and all the height the controls don't claim.
  //
  // NOTE this file has FOUR StyleSheet.create blocks (hudStyles, sheetStyles,
  // overlayPanelStyles, styles). A portrait override must live in the same one
  // as the style it overrides, or it resolves to undefined and silently does
  // nothing — which is exactly what happened when this sat beside the unrelated
  // `root` in overlayPanelStyles: the panel went full-width, the layout stayed
  // a row, and the camera stage was squeezed off-screen.
  rootPortrait: {flexDirection: 'column'},
  stage: {flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'},
  // Letterboxed 16:9 broadcast frame inside the stage.
  frame: {overflow: 'hidden', backgroundColor: '#000'},

  panel: {
    width: PANEL_W,
    minWidth: PANEL_W,
    backgroundColor: '#0E141C',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(255,255,255,0.10)',
    paddingLeft: 12,
    gap: 10,
  },
  // Portrait: full width beneath the stage. The divider moves to the top edge
  // to match, and the fixed 300pt width is dropped — on a phone that would
  // leave the controls in a column narrower than the preview above them.
  panelPortrait: {
    width: '100%',
    height: '100%',
    borderLeftWidth: 0,
    paddingLeft: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  panelClipPortrait: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 0,
  },
  panelHeader: {flexDirection: 'row', alignItems: 'center', gap: 10},
  panelHideBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginLeft: 'auto',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  panelReveal: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    zIndex: 20,
  },
  panelRevealPortrait: {
    left: 0,
    right: 0,
    top: undefined,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingTop: 8,
  },
  panelRevealStop: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(242,59,71,0.14)',
    borderWidth: 1.5,
    borderColor: '#F23B47',
  },
  panelSport: {
    color: '#8A97A5',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  panelStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  panelBattery: {flexDirection: 'row', alignItems: 'center', gap: 4},
  panelBatteryText: {color: '#8A97A5', fontSize: 11, fontWeight: '600'},
  panelScroll: {flex: 1},
  panelScrollContent: {gap: 16, paddingBottom: 8},
  panelSection: {gap: 8},
  panelScoreHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  panelHistory: {flexDirection: 'row', alignItems: 'center', gap: 6},
  panelIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  panelLabel: {
    color: '#61707F',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  panelIconRow: {flexDirection: 'row', gap: 8},
  panelZoomRow: {flexDirection: 'row', gap: 8},
  panelTrigger: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  panelTriggerOn: {backgroundColor: 'rgba(28,126,214,0.28)', borderColor: 'rgba(77,171,247,0.55)'},
  panelTriggerText: {color: '#F4F2EE', fontSize: 13, fontWeight: '700'},
  panelHint: {color: '#61707F', fontSize: 11, marginTop: 2},
  panelFooter: {gap: 10},
  panelFooterRow: {flexDirection: 'row', justifyContent: 'center', gap: 10},
  panelGoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: '#F23B47',
    overflow: 'hidden',
  },
  panelGoBtnStop: {
    backgroundColor: 'rgba(242,59,71,0.14)',
    borderWidth: 1.5,
    borderColor: '#F23B47',
  },
  panelGoText: {color: '#fff', fontSize: 14, fontWeight: '700', letterSpacing: 0.3},
  panelGoTextStop: {color: '#F23B47'},
  topBar: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  // Circular back button — matches the camera-switch button and the app's
  // standardised circular back affordance.
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,15,18,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  topLeftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // Sport + format context chip, matched to the status pill's dark glass look.
  sportChip: {
    backgroundColor: 'rgba(10,13,18,0.72)',
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexShrink: 1,
  },
  sportChipText: {
    color: '#C9D1DA',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  statusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topBarSpacer: { flex: 1 },
  // Camera quick-control cluster — vertically centred on the left edge
  // (top 56 clears the top bar; `bottom` is set inline to clear the HUD).
  leftCluster: {
    position: 'absolute',
    top: 56,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    zIndex: 15,
  },
  zoomRow: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    zIndex: 15,
  },
  zoomBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,15,18,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  zoomBtnActive: {
    backgroundColor: '#00F0FF',
    borderColor: '#00F0FF',
  },
  zoomBtnText: {
    color: '#F4F2EE',
    fontSize: 10,
    fontWeight: '700',
  },
  zoomBtnTextActive: {
    color: '#fff',
  },
  ctrlBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,15,18,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  ctrlBtnActive: {
    backgroundColor: '#F4F2EE',
    borderColor: '#F4F2EE',
  },
  ctrlBtnDanger: {
    backgroundColor: 'rgba(242,59,71,0.9)',
    borderColor: 'rgba(242,59,71,0.9)',
  },
  // Near-black, not pure black: a shutter over the shot, not the app dying.
  flipVeil: {backgroundColor: '#05070A'},
  focusReticle: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#FFEB3B',
  },
  // Covers the black camera view during the brief native warmup so the screen
  // reads as "loading" rather than broken. Sits behind the top bar / sidebar.
  cameraLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0B0E13',
    gap: 12,
    zIndex: 120,
  },
  cameraLoadingText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  cameraPhaseText: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 12,
    marginTop: -6,
  },
  cameraFailedBody: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 48,
  },
  cameraFailedRow: {flexDirection: 'row', gap: 10, marginTop: 4},
  cameraFailedBtn: {
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#1C7ED6',
  },
  cameraFailedBtnGhost: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  cameraFailedBtnText: {color: '#FFFFFF', fontSize: 14, fontWeight: '600'},
  hiddenCapture: {
    position: 'absolute',
    top: -2000,
    left: 0,
    opacity: 0,
  },
  // ── Right action cluster ──
  // Vertically centred stack on the right edge: Overlays · GO LIVE · More.
  // `right`/`bottom` are set inline from the safe-area insets + HUD height.
  rightCluster: {
    position: 'absolute',
    top: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    zIndex: 20,
  },
  hudRoundBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,15,18,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  hudDirtyDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#4DABF7',
    borderWidth: 1.5,
    borderColor: '#0B0C09',
  },
  // Round GO LIVE "shutter" — the camera-app pattern: big red circle with a
  // white ring, pulsing halo behind, tiny caption below.
  goWrap: { alignItems: 'center', gap: 5 },
  goBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F23B47',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.92)',
    shadowColor: '#F23B47',
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  goHalo: {
    position: 'absolute',
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#F23B47',
  },
  // Camera not up yet — GO LIVE is momentarily disabled so a broadcast can't
  // start on a black feed.
  goBtnDisabled: { opacity: 0.5, shadowOpacity: 0, elevation: 0 },
  goBtnStop: {
    backgroundColor: '#1B232E',
    borderColor: 'rgba(242,59,71,0.85)',
    shadowOpacity: 0,
    elevation: 0,
  },
  goCaption: {
    color: '#F4F2EE',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },

  // ── Bottom score HUD ──
  // Full-bleed glass bar (left/right 0 so it touches the notch edges);
  // content is safe-area padded inline.
  scoreHUD: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: HUD_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    backgroundColor: 'rgba(8,10,14,0.88)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
    zIndex: 20,
  },
  hudCenter: { flexDirection: 'row', gap: 8, paddingHorizontal: 4 },
  hudMiniBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  hudMiniBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'transparent',
  },

  // Critical-point badge floats at the foot of the camera stage.
  // Background colour comes inline from criticalStyle().
  criticalFloat: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 16,
    alignItems: 'center',
    zIndex: 19,
  },
  criticalBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: 'center',
  },
  criticalBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  matchOverBadge: { backgroundColor: '#F59E0B' },

  // Common-stream trigger chips (replace the scorebar inside the HUD).
  triggerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  triggerChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  triggerChipOn: { backgroundColor: '#1c6ccb', borderColor: '#1c6ccb' },
  triggerChipText: { color: '#F4F2EE', fontSize: 12, fontWeight: '700' },
  triggerHint: { color: '#8A97A5', fontSize: 11, marginLeft: 4 },

  errorBanner: {
    position: 'absolute',
    // left / right / bottom are set inline (safe-area + HUD clearance).
    backgroundColor: 'rgba(183,28,28,0.92)',
    borderRadius: 8,
    padding: 10,
  },
  errorText: { color: '#fff', fontSize: 12 },
  // ── Stream ended: the broadcast summary ────────────────────────────────
  // A CARD on the frozen frame, not a wash over it. The old 95% flat fill hid
  // the last thing you shot, which made the end of a broadcast look like an
  // error dialog. A light scrim plus a frosted card keeps the frame readable
  // underneath — "that is what you just put out" — while the summary stays
  // legible over whatever it happens to be.
  endedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6,9,13,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 100,
  },
  // WIDE. This screen is landscape-locked, and the column it replaced left two
  // thirds of the frame empty — a shape that reads as a phone dialog dropped
  // into a broadcast tool.
  endedCard: {
    width: '100%',
    maxWidth: 620,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 18,
    gap: 16,
  },

  endedHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12},
  endedStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    // A capsule because it is a STATUS badge — one of the few places the pill
    // shape carries meaning (CLAUDE.md → Shape and depth).
    borderRadius: 999,
    backgroundColor: 'rgba(242,59,71,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(242,59,71,0.38)',
  },
  endedStatusDot: {width: 7, height: 7, borderRadius: 999, backgroundColor: '#F23B47'},
  endedStatusText: {color: '#FF8A91', fontSize: 11, fontWeight: '800', letterSpacing: 0.5},
  endedDest: {flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1},
  endedDestText: {color: '#C5CFD9', fontSize: 13, fontWeight: '600'},

  // ── The result ──
  // The reason this screen exists in a SCOREBOARD app. Team names flank the
  // figure so it reads as a fixture rather than a statistic.
  endedScore: {flexDirection: 'row', alignItems: 'center', gap: 14},
  endedTeam: {flex: 1, minWidth: 0},
  endedTeamName: {color: '#F4F2EE', fontSize: 16, fontWeight: '700'},
  endedTeamNameRight: {textAlign: 'right'},
  endedScoreMid: {alignItems: 'center', gap: 2},
  endedScoreValue: {
    color: '#F4F2EE',
    fontSize: 40,
    fontWeight: '800',
    // Tabular so a 2-1 and a 2-0 do not shift the dash between them.
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
  },
  endedScoreDash: {color: '#5C6672'},
  endedScoreMeta: {color: '#8A97A5', fontSize: 12, fontWeight: '600'},
  endedCommonTitle: {color: '#F4F2EE', fontSize: 22, fontWeight: '700', lineHeight: 27},

  // ── The numbers ──
  endedStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  endedStat: {gap: 1},
  endedStatValue: {color: '#F4F2EE', fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums']},
  endedStatLabel: {color: '#8A97A5', fontSize: 11, fontWeight: '600'},
  endedStatRule: {width: StyleSheet.hairlineWidth, height: 26, backgroundColor: 'rgba(255,255,255,0.12)'},

  // ── The actions ──
  // One filled button, two ghosts, one plain link. Four equally-weighted
  // buttons is four decisions; this is one obvious next step and three ways out.
  endedActions: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10},
  endedActionsSpacer: {flex: 1},
  endedPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#F23B47',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 14,
  },
  endedPrimaryText: {color: '#fff', fontSize: 13, fontWeight: '800', letterSpacing: 0.4},
  endedGhost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  endedGhostText: {color: '#F4F2EE', fontSize: 13, fontWeight: '600'},
  endedQuit: {paddingHorizontal: 8, paddingVertical: 13},
  endedQuitText: {color: '#8A97A5', fontSize: 13, fontWeight: '600'},

  // Shared by the two ERROR overlays below ("Couldn't prepare the broadcast",
  // "Couldn't go live"), which are still plain centred dialogs — an error has
  // no summary to present, so the card treatment above would be ceremony
  // around bad news. `endedActions` lays them out.
  endedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F23B47',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 14,
  },
  endedBtnSecondary: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  endedBtnText: {color: '#fff', fontSize: 13, fontWeight: '700', letterSpacing: 0.4},
  countdownOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 18,
    zIndex: 110,
  },
  countdownRing: {
    width: 116,
    height: 116,
    borderRadius: 58,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownText: {
    color: '#fff',
    fontSize: 56,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  countdownCaption: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  endingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 18,
    zIndex: 130,
  },
  endingText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
  },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(8,10,14,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 12,
    zIndex: 140,
  },
  errorIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(242,59,71,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(242,59,71,0.4)',
    marginBottom: 4,
  },
  errorTitle: {color: '#fff', fontSize: 18, fontWeight: '700', letterSpacing: -0.3},
  errorMessage: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 460,
    marginBottom: 8,
  },
});
