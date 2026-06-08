import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Share,
  PanResponder,
  Animated,
  Modal,
  ActivityIndicator,
} from 'react-native';
import StreamingBridge from './StreamingBridge';
import {ensureStreamPermissions, showStreamPermissionAlert} from './permissions';
import {useFocusEffect} from '@react-navigation/native';
import CameraPreviewView from './CameraPreviewView';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import StreamStatusIndicator from './StreamStatusIndicator';
import AudioLevelMeter from './AudioLevelMeter';
import {getTemplate} from '../../components/scoreboards';
import useStreaming, {STREAM_STATUS} from './useStreaming';
import usePadelScore from './scoring/usePadelScore';
import {saveMatch} from '../history/data';
import {anchorStyle} from './overlayPosition';
import ScoringToast from './ScoringToast';

// Base content width of the right control column. The live safe-area inset on
// the notch side is ADDED to this at render time so the usable column never
// shrinks behind the notch (which was truncating team names in landscape).
const SIDEBAR_WIDTH = 196;

export default function StreamScreen({route, navigation}) {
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
  } = route.params || {};
  const template = getTemplate(templateId);
  const Scoreboard = template.component;

  const {status, bitrate, duration, error, thermalThrottle, health, audioLevel, startPreview, startStream, stopStream, updateOverlay} =
    useStreaming();

  const {
    state: score,
    display,
    awardPoint: awardPointRaw,
    undo,
    redo,
    reset: resetScoreRaw,
    canUndo,
    canRedo,
    lastEvent,
    criticalPoint,
  } = usePadelScore({goldenPoint: !!goldenPoint, setsToWin: setsToWin ?? 2});

  const awardPoint = useCallback(
    team => {
      if (!matchStartRef.current) {
        matchStartRef.current = Date.now();
      }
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
    Alert.alert(
      'Reset Score?',
      'Zeroes points, games, and sets. Team names and overlay stay as they are.',
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Reset', style: 'destructive', onPress: resetScore},
      ],
    );
  }, [resetScore]);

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
      const currentSet = hasPartialSet
        ? {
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
        });
      } catch (e) {
        Alert.alert('Save failed', e?.message || 'Could not save match.');
      }
    },
    [teamA, teamB, sport, sourceTemplateId, goldenPoint, platform],
  );

  // Prompt to save once when the match ends.
  useEffect(() => {
    if (!score.matchOver) return;
    if (matchSavePromptedRef.current) return;
    matchSavePromptedRef.current = true;
    const winnerName = score.winner === 'A' ? teamA || 'Team A' : teamB || 'Team B';
    Alert.alert(
      'Match Complete',
      `${winnerName} wins. Save this match to history?`,
      [
        {text: 'Skip', style: 'cancel'},
        {text: 'Save', onPress: () => handleSaveMatch(score)},
      ],
    );
  }, [score, teamA, teamB, handleSaveMatch]);

  const [overlayVisible, setOverlayVisible] = useState(true);
  const [streamEnded, setStreamEnded] = useState(false);
  // True from screen focus until the native preview reports back that the
  // capture session is running. Drives the "Starting camera…" placeholder so
  // the brief camera warmup never reads as a broken black screen.
  const [cameraStarting, setCameraStarting] = useState(true);
  const [finalDuration, setFinalDuration] = useState(0);
  // Bottom sheet of less-frequent actions (Reset, overlay toggle, share).
  // Decluttering the sidebar keeps the primary scoring controls high-contrast
  // and easy to hit during a match.
  const [moreOpen, setMoreOpen] = useState(false);

  const scoreBoardRef = useRef(null);
  const viewShotRef = useRef(null);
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

  // Own the camera only while this screen is focused. React Navigation keeps
  // the previous screen (StreamPreview) mounted on push, so unmount-driven
  // teardown isn't enough — the native camera would stay bound to the wrong
  // OpenGlView. useFocusEffect runs on every focus transition, so going
  // Preview → Stream → Preview hands the camera off cleanly each time.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setCameraStarting(true);
      (async () => {
        const {granted, neverAskAgain} = await ensureStreamPermissions();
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
    }, [startPreview, stopStream]),
  );

  // Push the chosen anchor down to native compositing. Re-emitted if the
  // user ever changes it mid-screen (not exposed today, but the call is
  // idempotent so cheap to re-run on mount/change).
  useEffect(() => {
    if (StreamingBridge.setOverlayPosition) {
      StreamingBridge.setOverlayPosition(overlayPosition);
    }
  }, [overlayPosition]);

  // ── Camera controls: switch, tap-to-focus, pinch-to-zoom ──
  const [previewLayout, setPreviewLayout] = useState({width: 0, height: 0});
  const [focusReticle, setFocusReticle] = useState(null);
  const focusReticleOpacity = useRef(new Animated.Value(0)).current;
  const zoomFactorRef = useRef(1.0);
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(1.0);
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 5.0;

  const handleSwitchCamera = useCallback(async () => {
    try {
      zoomFactorRef.current = 1.0;
      await StreamingBridge.switchCamera();
    } catch (e) {
      Alert.alert('Switch failed', e?.message || 'Could not switch camera');
    }
  }, []);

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
          setFocusReticle({x: t.locationX, y: t.locationY});
          focusReticleOpacity.setValue(1);
          Animated.timing(focusReticleOpacity, {
            toValue: 0,
            duration: 700,
            delay: 300,
            useNativeDriver: true,
          }).start(() => setFocusReticle(null));
        }
        pinchStartDistRef.current = null;
      },
    }),
  ).current;

  // Build a tiny hash of the values the scoreboard component actually renders.
  // If the hash didn't change, the captured PNG would be byte-identical, so we
  // skip the entire view-shot → base64 → native-decode round trip.
  const overlayHash =
    `${overlayVisible ? 1 : 0}|${teamA}|${teamB}|${display.pointsA}|${display.pointsB}|` +
    `${score.gamesA}|${score.gamesB}|${score.setsA}|${score.setsB}|${score.servingTeam || ''}`;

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

  // Re-capture only when the rendered overlay would actually change, and
  // never more than once per OVERLAY_MIN_INTERVAL_MS. If a change arrives
  // inside the cooldown, defer it to a trailing-edge timer so the final
  // state always reaches the wire.
  useEffect(() => {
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
  }, [overlayHash, captureAndPushOverlay]);

  const handleStart = useCallback(async () => {
    if (!rtmpUrl) {
      Alert.alert('Error', 'No RTMP URL configured.');
      return;
    }
    const {granted, neverAskAgain} = await ensureStreamPermissions();
    if (!granted) {
      showStreamPermissionAlert(neverAskAgain);
      return;
    }
    setStreamEnded(false);
    setFinalDuration(0);
    await startStream(rtmpUrl, streamConfig);
    // Push initial overlay
    captureAndPushOverlay();
  }, [rtmpUrl, streamConfig, startStream, captureAndPushOverlay]);

  const handleStop = useCallback(async () => {
    Alert.alert('End Stream', 'Stop the live stream?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Stop',
        style: 'destructive',
        onPress: async () => {
          // Capture duration before stopStream resets it.
          setFinalDuration(duration);
          await stopStream();
          setStreamEnded(true);

          // If the match never reached a best-of win (typical for casual
          // streams), the matchOver effect above never fires — so we'd lose
          // the result. Prompt here too if any points were scored. The
          // ref guard makes this safe to call alongside the matchOver path.
          const anyPoints =
            !!matchStartRef.current ||
            score.setsA > 0 ||
            score.setsB > 0 ||
            (score.setHistory && score.setHistory.length > 0);
          if (anyPoints && !matchSavePromptedRef.current) {
            matchSavePromptedRef.current = true;
            // Defer until the "End Stream" alert has fully dismissed. iOS drops
            // a second alert presented while the first is still animating out,
            // so presenting synchronously here makes the save prompt never
            // appear. The dismiss animation isn't a tracked interaction, so a
            // short timeout that outlasts it (~0.3s) is the reliable gate.
            setTimeout(() => {
              Alert.alert(
                'Save Match?',
                'Save the current score to your match history?',
                [
                  {text: 'Skip', style: 'cancel'},
                  {text: 'Save', onPress: () => handleSaveMatch(score)},
                ],
              );
            }, 450);
          }
        },
      },
    ]);
  }, [stopStream, duration, score, handleSaveMatch]);

  const handleStreamAgain = useCallback(async () => {
    setStreamEnded(false);
    setFinalDuration(0);
    // Re-attach the camera session so the preview is live again before GO LIVE.
    await startPreview();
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
      Alert.alert('Stream is Active', 'Stop the stream before leaving.', [
        {text: 'OK'},
      ]);
      return;
    }
    navigation.goBack();
  }, [status, navigation]);

  const canStart =
    status === STREAM_STATUS.IDLE || status === STREAM_STATUS.ERROR;

  return (
    <View style={styles.root}>
      {/* Camera Preview — fills the screen. Wrapper view captures gestures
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

      {/* ── TOP BAR ── */}
      <View style={[styles.topBar, {paddingLeft: insets.left + 12, paddingRight: insets.right + 12}]}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Text style={styles.backText}>{'← Setup'}</Text>
        </TouchableOpacity>

        <View style={styles.statusGroup}>
          <StreamStatusIndicator
            status={status}
            duration={duration}
            bitrate={bitrate}
            thermalThrottle={thermalThrottle}
            videoHeight={streamConfig?.height}
            health={health}
          />
          {status === STREAM_STATUS.LIVE && <AudioLevelMeter level={audioLevel} />}
        </View>

        <View style={styles.topBarRight}>
          <TouchableOpacity
            onPress={handleSwitchCamera}
            style={styles.topIconBtn}
            accessibilityLabel="Switch camera">
            <Text style={styles.topIconBtnText}>⟲</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── SCOREBOARD OVERLAY — positioned at the user-chosen anchor.
            Native compositing uses the same anchor (see setOverlayPosition
            effect above), so the burned-in stream and on-screen layout match. */}
      {overlayVisible && (
        <View style={anchorStyle(overlayPosition, insets)}>
          <Scoreboard
            ref={scoreBoardRef}
            teamA={teamA}
            teamB={teamB}
            pointsA={display.pointsA}
            pointsB={display.pointsB}
            gamesA={score.gamesA}
            gamesB={score.gamesB}
            setsA={score.setsA}
            setsB={score.setsB}
            servingTeam={score.servingTeam}
            width={400}
          />
        </View>
      )}

      {/*
        Hidden ViewShot — captures scoreboard as PNG for native compositing.
        Positioned offscreen so it doesn't appear in the camera preview.
      */}
      <View style={styles.hiddenCapture} pointerEvents="none">
        <ViewShot
          ref={viewShotRef}
          options={{format: 'png', quality: 1.0, result: 'base64'}}>
          <Scoreboard
            teamA={teamA}
            teamB={teamB}
            pointsA={display.pointsA}
            pointsB={display.pointsB}
            gamesA={score.gamesA}
            gamesB={score.gamesB}
            setsA={score.setsA}
            setsB={score.setsB}
            servingTeam={score.servingTeam}
            width={720}
          />
        </ViewShot>
      </View>

      {/* ── Scoring toast: brief banner at top of screen when a game/set/match
            transition fires. Controller-only — never burned into the stream. */}
      <ScoringToast event={lastEvent} teamA={teamA} teamB={teamB} />

      {/* ── RIGHT SIDEBAR ──
           Operator scoring controls + primary stream toggle. Secondary
           actions (overlay toggle, share, reset) live in the More sheet
           to keep this column high-contrast and uncluttered. */}
      <View
        style={[
          styles.sidebar,
          {width: SIDEBAR_WIDTH + insets.right, paddingRight: insets.right + 10},
        ]}>
        {/* Critical-point badge slots above the team cards. Reserves space
            even when empty so the cards don't reflow as state changes. */}
        <View style={styles.criticalSlot}>
          {criticalPoint && !score.matchOver ? (
            <View style={[styles.criticalBadge, criticalStyle(criticalPoint.type)]}>
              <Text style={styles.criticalBadgeText} numberOfLines={1}>
                {criticalLabel(criticalPoint, teamA, teamB)}
              </Text>
            </View>
          ) : score.matchOver ? (
            <View style={[styles.criticalBadge, {backgroundColor: '#FFA000'}]}>
              <Text style={styles.criticalBadgeText} numberOfLines={1}>
                MATCH · {(score.winner === 'A' ? teamA : teamB) || score.winner}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.sidebarBody}>
          <TeamScoreCard
            label={(teamA || 'Team A').toUpperCase()}
            point={display.pointsA}
            games={score.gamesA}
            sets={score.setsA}
            tint="#2196F3"
            serving={score.servingTeam === 'A'}
            disabled={score.matchOver}
            onPress={() => awardPoint('A')}
          />
          <TeamScoreCard
            label={(teamB || 'Team B').toUpperCase()}
            point={display.pointsB}
            games={score.gamesB}
            sets={score.setsB}
            tint="#4CAF50"
            serving={score.servingTeam === 'B'}
            disabled={score.matchOver}
            onPress={() => awardPoint('B')}
          />

          <View style={styles.actionRow}>
            <SquareIconBtn label="↶" caption="Undo" onPress={undo} disabled={!canUndo} />
            <SquareIconBtn label="↷" caption="Redo" onPress={redo} disabled={!canRedo} />
            <SquareIconBtn label="⋯" caption="More" onPress={() => setMoreOpen(true)} />
          </View>
        </View>

        {/* Primary CTA — GO LIVE / STOP. Always the most prominent control. */}
        {canStart ? (
          <TouchableOpacity style={styles.goLiveBtn} onPress={handleStart}>
            <View style={styles.goLiveDot} />
            <Text style={styles.goLiveBtnText}>GO LIVE</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.goLiveBtn, styles.stopBtn]}
            onPress={handleStop}
            disabled={status === STREAM_STATUS.CONNECTING}>
            <Text style={styles.goLiveBtnText}>
              {status === STREAM_STATUS.CONNECTING ? 'CONNECTING…' : 'STOP STREAM'}
            </Text>
          </TouchableOpacity>
        )}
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
        onResetScore={() => {
          setMoreOpen(false);
          handleResetScore();
        }}
        watchUrl={watchUrl}
        canShare={status === STREAM_STATUS.LIVE && !!watchUrl}
        onShare={() => {
          setMoreOpen(false);
          handleShareWatchUrl();
        }}
      />

      {/* Error Banner */}
      {error && (
        <View style={[styles.errorBanner, {right: SIDEBAR_WIDTH + insets.right + 12}]}>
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

      {/* Stream Ended overlay — covers the frozen camera frame after stop. */}
      {streamEnded && (
        <View style={styles.endedOverlay}>
          <Text style={styles.endedIcon}>■</Text>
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
              <Text style={styles.endedBtnText}>STREAM AGAIN</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.endedBtn, styles.endedBtnSecondary]}
              onPress={() => navigation.goBack()}>
              <Text style={styles.endedBtnText}>BACK TO SETUP</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

// Operator-facing team card. The explicit "+" button to the left of the team
// name is the score-increase control — making the gesture obvious during a
// fast rally rather than relying on a whole-card tap. Card colour tints the
// edge, the + button, and the serve dot so blue/green teams read at a glance.
function TeamScoreCard({label, point, games, sets, tint, serving, disabled, onPress}) {
  return (
    <View
      style={[
        teamCardStyles.card,
        {borderColor: tint},
        disabled && teamCardStyles.cardDisabled,
      ]}>
      <View style={teamCardStyles.headerRow}>
        <TouchableOpacity
          activeOpacity={0.7}
          style={[
            teamCardStyles.plusBtn,
            {backgroundColor: tint},
            disabled && teamCardStyles.plusBtnDisabled,
          ]}
          onPress={onPress}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`Add point to ${label}`}>
          <Text style={teamCardStyles.plusBtnText}>+</Text>
        </TouchableOpacity>
        <Text style={teamCardStyles.name} numberOfLines={1}>{label}</Text>
        {serving ? <View style={[teamCardStyles.serveDot, {backgroundColor: tint}]} /> : null}
      </View>
      <View style={teamCardStyles.mainRow}>
        <Text style={teamCardStyles.point} numberOfLines={1}>
          {String(point)}
        </Text>
        <View style={teamCardStyles.metaCol}>
          <View style={teamCardStyles.metaGroup}>
            <Text style={teamCardStyles.metaKey}>GAMES</Text>
            <Text style={teamCardStyles.metaVal}>{games}</Text>
          </View>
          <View style={teamCardStyles.metaGroup}>
            <Text style={teamCardStyles.metaKey}>SETS</Text>
            <Text style={teamCardStyles.metaVal}>{sets}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

// Square icon button — used for Undo / Redo / More. Fills the action row at
// equal flex, has a clearly visible filled background, and dims when
// disabled so it's still distinguishable from the active state.
function SquareIconBtn({label, caption, onPress, disabled}) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={[squareBtnStyles.btn, disabled && squareBtnStyles.btnDisabled]}
      onPress={onPress}
      disabled={disabled}>
      <Text style={[squareBtnStyles.icon, disabled && squareBtnStyles.iconDim]}>
        {label}
      </Text>
      <Text style={[squareBtnStyles.caption, disabled && squareBtnStyles.iconDim]}>
        {caption}
      </Text>
    </TouchableOpacity>
  );
}

// Slide-up modal sheet for less-frequent actions (overlay toggle, reset,
// share). Backdrop dismisses. `supportedOrientations` lists every
// orientation the host screen allows — StreamScreen is landscape-locked,
// so only landscape values are needed.
function MoreActionsSheet({visible, onClose, overlayVisible, onToggleOverlay, onResetScore, canShare, onShare}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}>
      <TouchableOpacity activeOpacity={1} style={sheetStyles.backdrop} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={sheetStyles.sheet} onPress={() => {}}>
          <View style={sheetStyles.grip} />
          <Text style={sheetStyles.title}>More actions</Text>

          <SheetRow
            icon={overlayVisible ? '◉' : '○'}
            label={overlayVisible ? 'Hide overlay from stream' : 'Show overlay on stream'}
            sub={overlayVisible ? 'Viewers will see the bare camera feed' : 'Restore the burned-in scoreboard'}
            onPress={onToggleOverlay}
          />

          {canShare ? (
            <SheetRow
              icon="↗"
              label="Share watch link"
              sub="Send the public viewing URL"
              onPress={onShare}
            />
          ) : null}

          <SheetRow
            icon="⟲"
            label="Reset score"
            sub="Zeros points / games / sets, keeps team names"
            danger
            onPress={onResetScore}
          />

          <TouchableOpacity style={sheetStyles.cancel} onPress={onClose}>
            <Text style={sheetStyles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function SheetRow({icon, label, sub, danger, onPress}) {
  return (
    <TouchableOpacity activeOpacity={0.75} style={sheetStyles.row} onPress={onPress}>
      <View style={[sheetStyles.rowIcon, danger && sheetStyles.rowIconDanger]}>
        <Text style={[sheetStyles.rowIconText, danger && sheetStyles.rowIconTextDanger]}>{icon}</Text>
      </View>
      <View style={sheetStyles.rowText}>
        <Text style={[sheetStyles.rowLabel, danger && sheetStyles.rowLabelDanger]}>{label}</Text>
        <Text style={sheetStyles.rowSub} numberOfLines={1}>{sub}</Text>
      </View>
    </TouchableOpacity>
  );
}

const teamCardStyles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  cardDisabled: {opacity: 0.45},
  headerRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  // Explicit, tinted "+" button — the obvious score-increase control, sat to
  // the left of the team name.
  plusBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtnDisabled: {opacity: 0.4},
  plusBtnText: {color: '#fff', fontSize: 26, fontWeight: '800', lineHeight: 28, marginTop: -2},
  name: {
    flex: 1,
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  serveDot: {width: 8, height: 8, borderRadius: 4},
  mainRow: {flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between'},
  point: {
    minWidth: 44,
    color: '#fff',
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: 0.5,
    lineHeight: 42,
  },
  metaCol: {flexDirection: 'row', gap: 14, paddingBottom: 4},
  metaGroup: {alignItems: 'center'},
  metaKey: {color: '#777', fontSize: 8, fontWeight: '800', letterSpacing: 1},
  metaVal: {color: '#eee', fontSize: 15, fontWeight: '800', marginTop: 1},
});

const squareBtnStyles = StyleSheet.create({
  btn: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  btnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.04)',
  },
  icon: {color: '#fff', fontSize: 18, lineHeight: 22, fontWeight: '800'},
  iconDim: {color: '#555'},
  caption: {color: '#bbb', fontSize: 9, fontWeight: '700', letterSpacing: 1, marginTop: 2},
});

const sheetStyles = StyleSheet.create({
  // Backdrop covers the camera so the dimmed look reads as "modal".
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#181A1F',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 18,
    gap: 8,
  },
  grip: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3a3d44',
    marginBottom: 6,
  },
  title: {
    color: '#fff',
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
  rowIconDanger: {backgroundColor: 'rgba(239,83,80,0.18)'},
  rowIconText: {color: '#fff', fontSize: 16, fontWeight: '700'},
  rowIconTextDanger: {color: '#EF5350'},
  rowText: {flex: 1, gap: 1},
  rowLabel: {color: '#fff', fontSize: 14, fontWeight: '600'},
  rowLabelDanger: {color: '#EF5350'},
  rowSub: {color: '#888', fontSize: 11},
  cancel: {
    marginTop: 6,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
  },
  cancelText: {color: '#fff', fontSize: 13, fontWeight: '700', letterSpacing: 1},
});

// Critical-point badge formatters. Match point is colour-coded red (highest
// stakes), set point orange, break point grey-blue.
function criticalLabel(cp, teamA, teamB) {
  const name = (cp.team === 'A' ? teamA : teamB) || `Team ${cp.team}`;
  const label =
    cp.type === 'matchPoint' ? 'MATCH POINT' :
    cp.type === 'setPoint'   ? 'SET POINT'   :
                                'BREAK POINT';
  return `${label} · ${name}`;
}

function criticalStyle(type) {
  if (type === 'matchPoint') return {backgroundColor: '#D32F2F'};
  if (type === 'setPoint')   return {backgroundColor: '#EF6C00'};
  return {backgroundColor: '#37474F'};
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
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
  // Refined back button — translucent dark capsule + chevron.
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: 'rgba(15,15,18,0.78)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  backText: {color: '#fff', fontSize: 13, fontWeight: '700', letterSpacing: 0.5},
  statusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // Single rounded icon button at top-right (camera switch).
  topIconBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,15,18,0.78)',
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  topIconBtnText: {color: '#fff', fontSize: 18, fontWeight: '700'},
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
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
    gap: 12,
    zIndex: 50,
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
  // ── Sidebar ──
  // The sidebar is structurally three vertical regions:
  //   1. criticalSlot — reserved vertical space for the badge so the cards
  //      below don't shift as critical/match-over state changes.
  //   2. sidebarBody — team cards + Undo/Redo/More action row.
  //   3. goLiveBtn — primary CTA pinned to the bottom.
  // Dark translucent fill with a hairline accent edge so it reads as a
  // proper panel against the camera feed underneath.
  sidebar: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    // width is set inline (SIDEBAR_WIDTH + safe-area inset).
    paddingTop: 54,
    paddingBottom: 14,
    paddingLeft: 12,
    backgroundColor: 'rgba(10,11,14,0.84)',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(255,255,255,0.10)',
    justifyContent: 'space-between',
  },
  criticalSlot: {minHeight: 22, justifyContent: 'center', marginBottom: 4},
  sidebarBody: {flex: 1, justifyContent: 'center', gap: 12},
  actionRow: {flexDirection: 'row', gap: 6, marginTop: 6},

  // Critical-point badge. Background colour comes inline from criticalStyle().
  criticalBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    alignItems: 'center',
  },
  criticalBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },

  // Primary CTA — solid red, prominent. Stop variant is muted grey so it
  // reads as a destructive-but-active state, not "off".
  goLiveBtn: {
    backgroundColor: '#E53935',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#E53935',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 2},
  },
  goLiveDot: {width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff'},
  stopBtn: {
    backgroundColor: '#3a3d44',
    shadowOpacity: 0,
  },
  goLiveBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  errorBanner: {
    position: 'absolute',
    bottom: 60,
    left: 20,
    // right is set inline to clear the sidebar (SIDEBAR_WIDTH + inset + gap).
    backgroundColor: 'rgba(183,28,28,0.92)',
    borderRadius: 8,
    padding: 10,
  },
  errorText: {color: '#fff', fontSize: 12},
  endedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
    paddingHorizontal: 32,
  },
  endedIcon: {
    color: '#444',
    fontSize: 64,
    marginBottom: 12,
  },
  endedTitle: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 4,
    marginBottom: 6,
  },
  endedSubtitle: {
    color: '#888',
    fontSize: 13,
    marginBottom: 28,
  },
  endedActions: {
    flexDirection: 'row',
    gap: 12,
  },
  endedBtn: {
    backgroundColor: '#D32F2F',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 8,
  },
  endedBtnSecondary: {
    backgroundColor: '#333',
  },
  endedBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
});
