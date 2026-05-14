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
  NativeModules,
  requireNativeComponent,
  Platform,
  Share,
  PanResponder,
  Animated,
} from 'react-native';
import StreamingBridge from '../modules/StreamingBridge';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import StreamStatusIndicator from '../components/StreamStatusIndicator';
import AudioLevelMeter from '../components/AudioLevelMeter';
import {getTemplate} from '../components/scoreboards';
import useStreaming, {STREAM_STATUS} from '../hooks/useStreaming';
import usePadelScore from '../scoring/usePadelScore';
import {saveMatch} from '../data/matches';

// Native camera preview view registered from native module
const CameraPreviewView = requireNativeComponent('CameraPreview');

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
    reset: resetScoreRaw,
    canUndo,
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
  const [finalDuration, setFinalDuration] = useState(0);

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

  // Start camera preview as soon as the screen mounts
  useEffect(() => {
    startPreview();
    return () => stopStream();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
            Alert.alert(
              'Save Match?',
              'Save the current score to your match history?',
              [
                {text: 'Skip', style: 'cancel'},
                {text: 'Save', onPress: () => handleSaveMatch(score)},
              ],
            );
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
            style={styles.iconBtn}>
            <Text style={styles.iconBtnText}>⟲</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setOverlayVisible(v => !v)}
            style={styles.overlayToggle}>
            <Text style={styles.overlayToggleText}>
              {overlayVisible ? 'Hide OVL' : 'Show OVL'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── SCOREBOARD OVERLAY — positioned bottom-left (visible on screen) ── */}
      {overlayVisible && (
        <View style={[styles.overlayPosition, {left: insets.left + 12, bottom: insets.bottom + 12}]}>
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

      {/* ── RIGHT PANEL: scoring controls + stream toggle ── */}
      <View style={[styles.rightPanel, {paddingRight: insets.right + 12}]}>
        {/* Score Buttons */}
        <View style={styles.scoreSection}>
          <Text style={styles.scoreSectionLabel}>SCORE</Text>

          <TouchableOpacity
            style={[
              styles.scoreBtn,
              styles.scoreBtnA,
              score.matchOver && styles.scoreBtnDisabled,
            ]}
            onPress={() => awardPoint('A')}
            disabled={score.matchOver}>
            <Text style={styles.scoreBtnTeam}>{(teamA || 'A').slice(0, 6)}</Text>
            <Text style={styles.scoreBtnPlus}>+1</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.scoreBtn,
              styles.scoreBtnB,
              score.matchOver && styles.scoreBtnDisabled,
            ]}
            onPress={() => awardPoint('B')}
            disabled={score.matchOver}>
            <Text style={styles.scoreBtnTeam}>{(teamB || 'B').slice(0, 6)}</Text>
            <Text style={styles.scoreBtnPlus}>+1</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.undoBtn, !canUndo && styles.scoreBtnDisabled]}
            onPress={undo}
            disabled={!canUndo}>
            <Text style={styles.undoBtnText}>↩ Undo</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.resetBtn} onPress={resetScore}>
            <Text style={styles.resetBtnText}>Reset</Text>
          </TouchableOpacity>

          {score.matchOver && (
            <Text style={styles.matchOverText}>
              MATCH OVER · {score.winner === 'A' ? teamA : teamB}
            </Text>
          )}
        </View>

        {/* Share watch URL — only when LIVE on a platform with a stable URL pattern */}
        {status === STREAM_STATUS.LIVE && watchUrl && (
          <TouchableOpacity style={styles.shareBtn} onPress={handleShareWatchUrl}>
            <Text style={styles.shareBtnText}>↗ SHARE LINK</Text>
          </TouchableOpacity>
        )}

        {/* Stream Toggle */}
        {canStart ? (
          <TouchableOpacity style={styles.goLiveBtn} onPress={handleStart}>
            <Text style={styles.goLiveBtnText}>GO LIVE</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.goLiveBtn, styles.stopBtn]}
            onPress={handleStop}
            disabled={status === STREAM_STATUS.CONNECTING}>
            <Text style={styles.goLiveBtnText}>
              {status === STREAM_STATUS.CONNECTING ? 'CONNECTING...' : 'STOP'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Error Banner */}
      {error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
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
  backBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
  },
  backText: {color: '#fff', fontSize: 13, fontWeight: '600'},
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
  overlayToggle: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
  },
  overlayToggleText: {color: '#fff', fontSize: 12, fontWeight: '600'},
  iconBtn: {
    width: 36,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
  },
  iconBtnText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  focusReticle: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#FFEB3B',
  },
  overlayPosition: {
    position: 'absolute',
    zIndex: 5,
  },
  hiddenCapture: {
    position: 'absolute',
    top: -2000,
    left: 0,
    opacity: 0,
  },
  rightPanel: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 140,
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  scoreSection: {
    gap: 8,
    paddingHorizontal: 8,
    flex: 1,
    justifyContent: 'center',
  },
  scoreSectionLabel: {
    color: '#888',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    textAlign: 'center',
    marginBottom: 4,
  },
  scoreBtn: {
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  scoreBtnA: {backgroundColor: '#1565C0'},
  scoreBtnB: {backgroundColor: '#2E7D32'},
  scoreBtnTeam: {color: '#fff', fontSize: 10, fontWeight: '600'},
  scoreBtnPlus: {color: '#fff', fontSize: 22, fontWeight: '800'},
  undoBtn: {
    backgroundColor: '#333',
    borderRadius: 6,
    paddingVertical: 8,
    alignItems: 'center',
  },
  undoBtnText: {color: '#fff', fontSize: 12, fontWeight: '600'},
  resetBtn: {
    paddingVertical: 6,
    alignItems: 'center',
  },
  resetBtnText: {color: '#666', fontSize: 11},
  scoreBtnDisabled: {
    opacity: 0.4,
  },
  matchOverText: {
    color: '#FFA000',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    textAlign: 'center',
    marginTop: 4,
  },
  goLiveBtn: {
    backgroundColor: '#D32F2F',
    marginHorizontal: 8,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 8,
  },
  stopBtn: {backgroundColor: '#555'},
  goLiveBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  shareBtn: {
    backgroundColor: '#1565C0',
    marginHorizontal: 8,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  shareBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  errorBanner: {
    position: 'absolute',
    bottom: 60,
    left: 20,
    right: 160,
    backgroundColor: 'rgba(183,28,28,0.9)',
    borderRadius: 6,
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
