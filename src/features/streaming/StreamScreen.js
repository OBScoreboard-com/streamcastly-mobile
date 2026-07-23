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
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Share,
  PanResponder,
  Animated,
  Modal,
  ActivityIndicator,
  Linking,
  useWindowDimensions,
} from 'react-native';
import StreamingBridge from './StreamingBridge';
import { ensureStreamPermissions, showStreamPermissionAlert } from './permissions';
import { useFocusEffect } from '@react-navigation/native';
import CameraPreviewView from './CameraPreviewView';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import StreamStatusIndicator from './StreamStatusIndicator';
import { getTemplate } from '../../components/scoreboards';
import CommonOverlayLayer from '../../components/overlays/CommonOverlayLayer';
import { COMMON_OVERLAYS } from '../../components/overlays';
import useStreaming, { STREAM_STATUS } from './useStreaming';
import useMatchScore from './scoring/useMatchScore';
import { getSport } from './scoring';
import { saveMatch } from '../history/data';
import { setTemplateStatus, setTemplateFlags } from '../templates/data';
import MediaPickerSheet from '../media/MediaPickerSheet';
import { anchorStyle } from './overlayPosition';
import {
  useOverlayStack,
  useStackCapture,
  overlayStackHash,
  stackHasDynamicLayers,
  OverlayStackCanvas,
  OverlayManager,
  OverlayLibrarySheet,
} from './overlays';
import ScoringToast from './ScoringToast';
import ReconnectNotice from './ReconnectNotice';
import { scorePointHaptic } from './haptics';
import {SAMPLE_FLAG_A, SAMPLE_FLAG_B} from '../../assets/sample';
import {
  BackIcon,
  SwitchCameraIcon,
  EyeIcon,
  EyeOffIcon,
  ShareIcon,
  ResetIcon,
  PlusIcon,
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
  dialog,
} from '../../components/ui';
import ManualScoreSheet from './ManualScoreSheet';

// Height of the bottom score HUD bar (excluding the bottom safe-area inset,
// which is added as padding at render time). Floating elements that sit above
// the bar offset themselves by HUD_H + inset.
const HUD_H = 60;

export default function StreamScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const {
    rtmpUrl,
    watchUrl,
    streamConfig,
    teamA,
    teamB,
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
  } = route.params || {};
  const isCommon = streamType === 'common' || !!commonConfig;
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
  const hasStack = Array.isArray(overlays) && overlays.length > 0;
  const {width: winW} = useWindowDimensions();
  // The camera stage is narrower than the window now (the control panel takes
  // the rest), so on-screen overlays must size to the STAGE, not the window —
  // otherwise the scoreboard renders at full-screen scale and spills.
  const [stageSize, setStageSize] = useState({width: 0, height: 0});
  // Broadcast frame: the largest 16:9 box that fits the stage, centred. The
  // encoder ships 16:9, so fitting the preview to it means what the operator
  // sees is exactly what goes out (no hidden crop from aspect-fill).
  const stageW = stageSize.width || winW;
  const frameW = stageSize.height
    ? Math.min(stageSize.width, (stageSize.height * 16) / 9)
    : stageW;
  const frameH = Math.round((frameW * 9) / 16);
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
    startPreview, startStream, stopStream, updateOverlay,
  } = useStreaming();

  const {
    state: score,
    display,
    board,
    awardPoint: awardPointRaw,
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
    goldenPoint: scoringConfig?.goldenPoint ?? !!goldenPoint,
    setsToWin: scoringConfig?.setsToWin ?? setsToWin ?? 2,
    // Rally sports (badminton/pickleball/table tennis) carry their config here.
    ...(scoringConfig?.pointsToWin ? {pointsToWin: scoringConfig.pointsToWin} : {}),
    ...(scoringConfig?.gamesToWin ? {gamesToWin: scoringConfig.gamesToWin} : {}),
    ...(scoringConfig?.initialServer ? {initialServer: scoringConfig.initialServer} : {}),
    ...(scoringConfig?.tiebreak !== undefined ? {tiebreak: scoringConfig.tiebreak} : {}),
    ...(scoringConfig?.tiebreakTo ? {tiebreakTo: scoringConfig.tiebreakTo} : {}),
  });

  // Effective config for the manual score editor (mirrors the hook's inputs).
  const manualConfig = useMemo(
    () => ({
      ...sportMeta.config,
      goldenPoint: scoringConfig?.goldenPoint ?? !!goldenPoint,
      setsToWin: scoringConfig?.setsToWin ?? setsToWin ?? 2,
      ...(scoringConfig || {}),
    }),
    [sportMeta, scoringConfig, goldenPoint, setsToWin],
  );
  const [editScoreOpen, setEditScoreOpen] = useState(false);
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
  // during teardown. Both are pure-UI overlays over the frozen feed.
  const [countdown, setCountdown] = useState(null);
  const [ending, setEnding] = useState(false);
  // True from screen focus until the native preview reports back that the
  // capture session is running. Drives the "Starting camera…" placeholder so
  // the brief camera warmup never reads as a broken black screen.
  const [cameraStarting, setCameraStarting] = useState(!fromPreview);
  const [finalDuration, setFinalDuration] = useState(0);
  const isInitialFocusRef = useRef(true);
  // Bottom sheet of less-frequent actions (Reset, overlay toggle, share).
  // Decluttering the sidebar keeps the primary scoring controls high-contrast
  // and easy to hit during a match.
  const [moreOpen, setMoreOpen] = useState(false);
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

  // Own the camera only while this screen is focused. React Navigation keeps
  // the previous screen (StreamPreview) mounted on push, so unmount-driven
  // teardown isn't enough — the native camera would stay bound to the wrong
  // OpenGlView. useFocusEffect runs on every focus transition, so going
  // Preview → Stream → Preview hands the camera off cleanly each time.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const shouldShowLoader = !fromPreview || !isInitialFocusRef.current;
      if (shouldShowLoader) {
        setCameraStarting(true);
      }
      isInitialFocusRef.current = false;
      (async () => {
        const { granted, neverAskAgain } = await ensureStreamPermissions();
        if (cancelled) return;
        if (!granted) {
          setCameraStarting(false);
          showStreamPermissionAlert(neverAskAgain);
          return;
        }
        // startPreview resolves once the native session is running, which is
        // when frames begin flowing — hide the placeholder then.
        await startPreview();
        if (!cancelled) setCameraStarting(false);
      })();
      return () => {
        cancelled = true;
        stopStream();
      };
    }, [startPreview, stopStream, fromPreview]),
  );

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
  const [previewLayout, setPreviewLayout] = useState({ width: 0, height: 0 });
  const [focusReticle, setFocusReticle] = useState(null);
  const focusReticleOpacity = useRef(new Animated.Value(0)).current;
  const [zoomFactor, setZoomFactor] = useState(1.0);
  const zoomFactorRef = useRef(1.0);
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(1.0);
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 5.0;

  const handleZoomPreset = useCallback((factor) => {
    zoomFactorRef.current = factor;
    setZoomFactor(factor);
    StreamingBridge.setZoom(factor);
  }, []);

  const handleSwitchCamera = useCallback(async () => {
    try {
      zoomFactorRef.current = 1.0;
      setZoomFactor(1.0);
      // Flipping to the front camera kills the torch — reflect that in the UI.
      setTorchOn(false);
      await StreamingBridge.switchCamera();
    } catch (e) {
      dialog.alert('Switch failed', e?.message || 'Could not switch camera');
    }
  }, []);

  // Live quick toggles — mic mute + torch ("flash").
  const [muted, setMuted] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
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

  const cameraGestureResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) => {
        // Claim the gesture once it's clearly a pinch (two fingers) or a tap.
        return gesture.numberActiveTouches >= 2;
      },
      onPanResponderGrant: () => {
        pinchStartDistRef.current = null;
      },
      onPanResponderMove: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length === 2) {
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (pinchStartDistRef.current == null) {
            pinchStartDistRef.current = dist;
            pinchStartZoomRef.current = zoomFactorRef.current;
            return;
          }
          const ratio = dist / pinchStartDistRef.current;
          const next = Math.max(
            MIN_ZOOM,
            Math.min(MAX_ZOOM, pinchStartZoomRef.current * ratio),
          );
          zoomFactorRef.current = next;
          StreamingBridge.setZoom(next);
        }
      },
      onPanResponderRelease: (evt) => {
        // Single-finger tap → tap-to-focus.
        const t = evt.nativeEvent;
        if (
          pinchStartDistRef.current == null &&
          previewLayout.width > 0 &&
          previewLayout.height > 0
        ) {
          const nx = Math.max(0, Math.min(1, t.locationX / previewLayout.width));
          const ny = Math.max(0, Math.min(1, t.locationY / previewLayout.height));
          StreamingBridge.focusAt(nx, ny);
          // Show the focus reticle at the touch point briefly.
          setFocusReticle({ x: t.locationX, y: t.locationY });
          focusReticleOpacity.setValue(1);
          Animated.timing(focusReticleOpacity, {
            toValue: 0,
            duration: 700,
            delay: 300,
            useNativeDriver: true,
          }).start(() => setFocusReticle(null));
        } else {
          setZoomFactor(zoomFactorRef.current);
        }
        pinchStartDistRef.current = null;
      },
    }),
  ).current;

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
    // Never-empty rule: fall back to sample nation flags when none set.
    const effFlagA = flagA || SAMPLE_FLAG_A;
    const effFlagB = flagB || SAMPLE_FLAG_B;
    return {
      ...scoreboardProps,
      sets: cols,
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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, isCourtSwapped, flagA, flagB, seedA, seedB, teamAColor, teamBColor, teamALogoUrl, teamBLogoUrl, sponsors]);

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
  const stackContext = useMemo(
    () => ({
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
    }),
    [board, display, score, teamA, teamB, flagA, flagB, seedA, seedB, teamAColor, teamBColor, teamALogoUrl, teamBLogoUrl, sponsors, isCourtSwapped, commonTick, commonTriggers, matchClock],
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
    if (!rtmpUrl) {
      dialog.alert('Error', 'No RTMP URL configured.');
      return;
    }
    const { granted, neverAskAgain } = await ensureStreamPermissions();
    if (!granted) {
      showStreamPermissionAlert(neverAskAgain);
      return;
    }
    // 3-2-1 countdown before publishing (PRISM 3305/3321), then go live.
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
    setStreamEnded(false);
    setFinalDuration(0);
    // Optimistically flag the stream LIVE the moment the user commits to going
    // live (after the 3-2-1), so the Home Live tab + badge update instantly.
    // Best-effort — a failed status write must never block the broadcast.
    if (sourceTemplateId) {
      wasLiveRef.current = true;
      setTemplateStatus(sourceTemplateId, 'live').catch(() => {});
    }
    await startStream(rtmpUrl, streamConfig);
    // Push initial overlay
    if (hasStack) {
      captureStackNow();
    } else {
      captureAndPushOverlay();
    }
  }, [rtmpUrl, streamConfig, startStream, captureAndPushOverlay, hasStack, captureStackNow, sourceTemplateId]);

  const handleStop = useCallback(async () => {
    dialog.alert('End Stream', 'Stop the live stream?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: async () => {
          // Capture duration before stopStream resets it.
          setFinalDuration(duration);
          setEnding(true);
          await stopStream();
          setEnding(false);
          // Flipping streamEnded drives the save prompt (effect above) once the
          // End-Stream dialog has closed — no timing hacks, no double-prompt.
          setStreamEnded(true);
        },
      },
    ]);
  }, [stopStream, duration]);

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
    };
  };
  const leftTeam = isCourtSwapped ? 'B' : 'A';
  const rightTeam = isCourtSwapped ? 'A' : 'B';

  return (
    <View style={styles.root}>
      {/* ── LEFT: camera stage ──
           The feed and the burned-in overlay live here and nothing covers
           them; every control sits in the right panel. */}
      <View
        style={styles.stage}
        onLayout={e =>
          setStageSize({
            width: e.nativeEvent.layout.width,
            height: e.nativeEvent.layout.height,
          })
        }>
      {/* Broadcast frame — camera + burned-in overlays, letterboxed 16:9. */}
      <View style={[styles.frame, {width: frameW, height: frameH}]}>
      {/* Camera Preview — fills the frame. Wrapper view captures gestures
          (tap-to-focus, pinch-to-zoom) and measures bounds to translate
          touches into normalized device coordinates. */}
      <View
        style={StyleSheet.absoluteFill}
        onLayout={e =>
          setPreviewLayout({
            width: e.nativeEvent.layout.width,
            height: e.nativeEvent.layout.height,
          })
        }
        {...cameraGestureResponder.panHandlers}>
        <CameraPreviewView style={StyleSheet.absoluteFill} />
        {focusReticle && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.focusReticle,
              {
                left: focusReticle.x - 30,
                top: focusReticle.y - 30,
                opacity: focusReticleOpacity,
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
            fillParent
            animated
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
      {!isCommon && (criticalPoint && !score.matchOver ? (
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
      </View>

      {/* ── RIGHT: control panel ──
           Every operator control lives here so the camera frame stays clean. */}
      <View
        style={[
          styles.panel,
          {
            paddingTop: insets.top + 10,
            paddingRight: insets.right + 10,
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}>
        {/* Header: back + live status */}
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
        </View>
        <Text style={styles.panelSport} numberOfLines={1}>{sportFormatLabel}</Text>

        <ScrollView
          style={styles.panelScroll}
          contentContainerStyle={styles.panelScrollContent}
          showsVerticalScrollIndicator={false}>
          {/* Scoring */}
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
          ) : (
            <View style={styles.panelSection}>
              <Text style={styles.panelLabel}>SCORE</Text>
              <HUDTeamControl {...teamHUDProps(leftTeam)} />
              <HUDTeamControl {...teamHUDProps(rightTeam)} />
              <View style={styles.panelUndoRow}>
                <TouchableOpacity
                  style={[styles.panelMiniBtn, !canUndo && styles.hudMiniBtnDisabled]}
                  onPress={undo}
                  disabled={!canUndo}
                  accessibilityRole="button"
                  accessibilityLabel="Undo">
                  <UndoIcon size={16} color={canUndo ? '#F4F2EE' : '#566070'} />
                  <Text style={[styles.panelMiniText, !canUndo && styles.panelMiniTextOff]}>UNDO</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.panelMiniBtn, !canRedo && styles.hudMiniBtnDisabled]}
                  onPress={redo}
                  disabled={!canRedo}
                  accessibilityRole="button"
                  accessibilityLabel="Redo">
                  <RedoIcon size={16} color={canRedo ? '#F4F2EE' : '#566070'} />
                  <Text style={[styles.panelMiniText, !canRedo && styles.panelMiniTextOff]}>REDO</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Camera */}
          <View style={styles.panelSection}>
            <Text style={styles.panelLabel}>CAMERA</Text>
            <View style={styles.panelIconRow}>
              <TouchableOpacity
                style={[styles.ctrlBtn, torchOn && styles.ctrlBtnActive]}
                onPress={handleToggleFlash}
                accessibilityRole="button"
                accessibilityLabel="Toggle torch">
                <FlashlightIcon size={18} color={torchOn ? '#0B0F14' : '#F4F2EE'} />
              </TouchableOpacity>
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
              {[1.0, 1.5, 2.5].map(factor => {
                const isSelected = Math.abs(zoomFactor - factor) < 0.1;
                return (
                  <TouchableOpacity
                    key={factor}
                    onPress={() => handleZoomPreset(factor)}
                    style={[styles.zoomBtn, isSelected && styles.zoomBtnActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`Zoom ${factor}x`}>
                    <Text style={[styles.zoomBtnText, isSelected && styles.zoomBtnTextActive]}>
                      {factor}×
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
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
      </View>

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
              width={960}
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
        showScoring={!isCommon}
        servingName={(score.servingTeam === 'B' ? teamB : teamA) || `Team ${score.servingTeam}`}
        onSwitchServer={() => {
          switchServer();
          setMoreOpen(false);
        }}
        onEditScore={() => {
          setMoreOpen(false);
          setEditScoreOpen(true);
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
           only structural/content edits stage behind TAKE. */}
      {hasStack ? (
        <Modal
          visible={overlayPanelOpen}
          transparent
          animationType="slide"
          onRequestClose={closeOverlayPanel}
          supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}>
          <View style={overlayPanelStyles.root}>
            <TouchableOpacity
              activeOpacity={1}
              style={overlayPanelStyles.backdrop}
              onPress={closeOverlayPanel}
            />
            <View style={[overlayPanelStyles.panel, { paddingRight: insets.right + 12 }]}>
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
                  previewWidth={300}
                  onDragActiveChange={setOverlayPanelDragging}
                />
              </ScrollView>
            </View>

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
            />
          </View>
        </Modal>
      ) : null}

      {/* Error Banner — sits above the score HUD, clear of the right cluster. */}
      {error && (
        <View
          style={[
            styles.errorBanner,
            {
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

      {/* Stream Ended overlay — covers the frozen camera frame after stop. */}
      {streamEnded && (
        <View style={styles.endedOverlay}>
          <View style={styles.endedIconWrap}>
            <StopIcon size={30} color="#F23B47" strokeWidth={2} />
          </View>
          <Text style={styles.endedTitle}>STREAM ENDED</Text>
          {finalDuration > 0 && (
            <Text style={styles.endedSubtitle}>
              Streamed for {formatDuration(finalDuration)}
            </Text>
          )}
          <View style={styles.endedActions}>
            <TouchableOpacity
              style={styles.endedBtn}
              onPress={handleStreamAgain}>
              <LiveIcon size={16} color="#fff" />
              <Text style={styles.endedBtnText}>STREAM AGAIN</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.endedBtn, styles.endedBtnSecondary]}
              onPress={() => navigation.goBack()}>
              <BackIcon size={16} color="#F4F2EE" />
              <Text style={styles.endedBtnText}>BACK TO SETUP</Text>
            </TouchableOpacity>
          </View>

          {watchUrl ? (
            <View style={styles.endedLinks}>
              <TouchableOpacity
                style={styles.endedLinkBtn}
                onPress={() => Linking.openURL(watchUrl).catch(() => {})}>
                <Text style={styles.endedLinkText}>Open URL</Text>
              </TouchableOpacity>
              <View style={styles.endedLinkDivider} />
              <TouchableOpacity style={styles.endedLinkBtn} onPress={handleShareWatchUrl}>
                <ShareIcon size={15} color="#F4F2EE" />
                <Text style={styles.endedLinkText}>Share</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      )}

      {/* 3-2-1 go-live countdown — blocks the screen briefly before publish. */}
      {countdown != null && (
        <View style={styles.countdownOverlay}>
          <View style={styles.countdownRing}>
            <Text style={styles.countdownText}>{countdown}</Text>
          </View>
          <Text style={styles.countdownCaption}>Going live…</Text>
        </View>
      )}

      {/* "Ending live broadcast…" spinner during teardown (PRISM 3309/3325). */}
      {ending && (
        <View style={styles.endingOverlay} pointerEvents="auto">
          <ActivityIndicator size="large" color="#fff" />
          <Text style={styles.endingText}>Ending live broadcast…</Text>
        </View>
      )}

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

// MM:SS match clock for overlay boards (minutes padded to 2; grows past 60).
function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// One half of the bottom score HUD. `align="left"` puts the tinted "+" at the
// far (thumb-side) edge with the live point value facing the centre;
// `align="right"` mirrors it. The "+" is the only tap target — a fast rally
// needs one obvious, generous button per team, not a whole-card hit area.
function HUDTeamControl({ align, label, point, meta, tint, serving, disabled, onPress }) {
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
    <View style={[hudStyles.team, align === 'right' && hudStyles.teamRight]}>
      <TouchableOpacity
        activeOpacity={0.8}
        style={[
          hudStyles.plusBtn,
          { backgroundColor: tint },
          disabled && hudStyles.plusBtnDisabled,
        ]}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Add point to ${label}`}>
        <PlusIcon size={20} color="#fff" strokeWidth={2.75} />
      </TouchableOpacity>
      <View style={[hudStyles.info, align === 'right' && hudStyles.infoRight]}>
        <View style={hudStyles.nameRow}>
          {serving ? <View style={[hudStyles.serveDot, { backgroundColor: tint }]} /> : null}
          <Text style={hudStyles.name} numberOfLines={1}>{label}</Text>
        </View>
        <Text style={hudStyles.meta} numberOfLines={1}>{meta}</Text>
      </View>
      <Animated.Text
        style={[hudStyles.point, { transform: [{ scale: pointScale }] }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}>
        {String(point)}
      </Animated.Text>
    </View>
  );
}

// Slide-up modal sheet for less-frequent actions (overlay toggle, reset,
// share). Backdrop dismisses. `supportedOrientations` lists every
// orientation the host screen allows — StreamScreen is landscape-locked,
// so only landscape values are needed.
function MoreActionsSheet({ visible, onClose, overlayVisible, onToggleOverlay, isCourtSwapped, onToggleSwapSides, onResetScore, canShare, onShare, showFlags, teamA, teamB, flagA, flagB, onEditFlag, showScoring, servingName, onSwitchServer, onEditScore }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}>
      <TouchableOpacity activeOpacity={1} style={sheetStyles.backdrop} onPress={onClose}>
        <TouchableOpacity
          activeOpacity={1}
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

          {showScoring ? (
            <>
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

          <SheetRow
            icon={<ResetIcon size={18} color="#EF5350" />}
            label="Reset score"
            sub="Zeros the score, keeps team names"
            danger
            onPress={onResetScore}
          />
          </ScrollView>

          <TouchableOpacity style={sheetStyles.cancel} onPress={onClose}>
            <Text style={sheetStyles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </TouchableOpacity>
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
  // One team half of the score bar. row-reverse mirrors the layout so the
  // "+" always sits at the outer (thumb) edge and the point faces the centre.
  team: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  teamRight: { flexDirection: 'row-reverse' },
  plusBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtnDisabled: { opacity: 0.4 },
  info: { flex: 1, gap: 1 },
  infoRight: { alignItems: 'flex-end' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  serveDot: { width: 6, height: 6, borderRadius: 3 },
  name: {
    color: '#F4F2EE',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    flexShrink: 1,
  },
  meta: { color: '#8A929C', fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6 },
  // adjustsFontSizeToFit so word-points ("Deuce"/"Adv") shrink instead of
  // overflowing the fixed slot.
  point: {
    color: '#F4F2EE',
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
    minWidth: 46,
    textAlign: 'center',
  },
});

const sheetStyles = StyleSheet.create({
  // Backdrop covers the camera so the dimmed look reads as "modal".
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  flagPreviewImg: {width: 26, height: 18, borderRadius: 3},
  flagPreviewText: {fontSize: 18, color: '#F4F2EE'},
  sheet: {
    backgroundColor: '#151C24',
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
    fontWeight: '800',
    letterSpacing: 2,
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
  cancelText: { color: '#F4F2EE', fontSize: 13, fontWeight: '700', letterSpacing: 1 },
});

// Live overlay-manager panel — slides in from the right over the dark feed.
// Themed surfaces would clash with the intentionally-dark live screen, so this
// uses fixed dark chrome (the OverlayManager content inside is theme-aware).
const overlayPanelStyles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: {
    width: 360,
    maxWidth: '85%',
    backgroundColor: '#10161C',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { color: '#F4F2EE', fontSize: 13, fontWeight: '800', letterSpacing: 2 },
  done: { color: '#4DABF7', fontSize: 15, fontWeight: '700' },
});

// Critical-point badge formatters. Match point is colour-coded red (highest
// stakes), set point orange, break point grey-blue. Rally-point sports have
// no sets — the engine's 'setPoint' means "one point from winning the game".
function criticalLabel(cp, teamA, teamB, isRally) {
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
  return { backgroundColor: '#1565B0' };                            // deep azure — break point
}

const styles = StyleSheet.create({
  // Split console: camera stage on the left, controls on the right. Nothing
  // in the panel overlaps the feed, so the operator always sees a clean frame.
  root: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#0B0E13',
  },
  stage: {flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'},
  // Letterboxed 16:9 broadcast frame inside the stage.
  frame: {overflow: 'hidden', backgroundColor: '#000'},

  panel: {
    width: 300,
    backgroundColor: '#0E141C',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(255,255,255,0.10)',
    paddingLeft: 12,
    gap: 10,
  },
  panelHeader: {flexDirection: 'row', alignItems: 'center', gap: 10},
  panelSport: {
    color: '#8A97A5',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  panelScroll: {flex: 1},
  panelScrollContent: {gap: 16, paddingBottom: 8},
  panelSection: {gap: 8},
  panelLabel: {
    color: '#61707F',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  panelUndoRow: {flexDirection: 'row', gap: 8},
  panelMiniBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  panelMiniText: {color: '#F4F2EE', fontSize: 11, fontWeight: '800', letterSpacing: 0.6},
  panelMiniTextOff: {color: '#566070'},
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
  panelTriggerText: {color: '#F4F2EE', fontSize: 12.5, fontWeight: '700'},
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
  panelGoText: {color: '#fff', fontSize: 14, fontWeight: '800', letterSpacing: 1},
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
    fontWeight: '800',
    letterSpacing: 1,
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
    fontSize: 9.5,
    fontWeight: '800',
  },
  zoomBtnTextActive: {
    color: '#0C1116',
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
    borderColor: '#0B0E13',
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
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 1.2,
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
    fontWeight: '800',
    letterSpacing: 1.2,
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
  triggerHint: { color: '#8A97A5', fontSize: 10.5, marginLeft: 4 },

  errorBanner: {
    position: 'absolute',
    // left / right / bottom are set inline (safe-area + HUD clearance).
    backgroundColor: 'rgba(183,28,28,0.92)',
    borderRadius: 8,
    padding: 10,
  },
  errorText: { color: '#fff', fontSize: 12 },
  endedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(8,10,14,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
    paddingHorizontal: 32
  },
  endedIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(242,59,71,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(242,59,71,0.40)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  endedTitle: {
    color: '#F4F2EE',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 4,
    marginBottom: 6,
  },
  endedSubtitle: {
    color: '#99A1AB',
    fontSize: 13,
    marginBottom: 28,
  },
  endedActions: {
    flexDirection: 'row',
    gap: 12,
  },
  endedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F23B47',
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 12,
  },
  endedBtnSecondary: {
    backgroundColor: '#1B232E',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  endedBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  endedLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    gap: 4,
  },
  endedLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  endedLinkText: {
    color: '#F4F2EE',
    fontSize: 13,
    fontWeight: '700',
  },
  endedLinkDivider: {
    width: StyleSheet.hairlineWidth,
    height: 16,
    backgroundColor: 'rgba(255,255,255,0.20)',
  },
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
  errorTitle: {color: '#fff', fontSize: 18, fontWeight: '800', letterSpacing: -0.3},
  errorMessage: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 460,
    marginBottom: 8,
  },
});
