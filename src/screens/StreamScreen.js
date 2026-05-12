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
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import ViewShot from 'react-native-view-shot';
import StreamStatusIndicator from '../components/StreamStatusIndicator';
import {getTemplate} from '../components/scoreboards';
import useStreaming, {STREAM_STATUS} from '../hooks/useStreaming';
import usePadelScore from '../scoring/usePadelScore';

// Native camera preview view registered from native module
const CameraPreviewView = requireNativeComponent('CameraPreview');

export default function StreamScreen({route, navigation}) {
  const insets = useSafeAreaInsets();
  const {
    rtmpUrl,
    streamConfig,
    teamA,
    teamB,
    sport,
    platform,
    templateId,
    goldenPoint,
  } = route.params || {};
  const template = getTemplate(templateId);
  const Scoreboard = template.component;

  const {status, bitrate, duration, error, thermalThrottle, startPreview, startStream, stopStream, updateOverlay} =
    useStreaming();

  const {
    state: score,
    display,
    awardPoint,
    undo,
    reset: resetScore,
    canUndo,
  } = usePadelScore({goldenPoint: !!goldenPoint});

  const [overlayVisible, setOverlayVisible] = useState(true);
  const [streamEnded, setStreamEnded] = useState(false);
  const [finalDuration, setFinalDuration] = useState(0);

  const scoreBoardRef = useRef(null);
  const viewShotRef = useRef(null);
  const captureTimerRef = useRef(null);

  // Start camera preview as soon as the screen mounts
  useEffect(() => {
    startPreview();
    return () => stopStream();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Capture scoreboard as PNG and push to native compositor whenever score changes
  const captureAndPushOverlay = useCallback(() => {
    if (!viewShotRef.current || !overlayVisible) return;
    viewShotRef.current
      .capture()
      .then(base64Uri => {
        // Strip data URI prefix — native module expects raw base64
        const base64 = base64Uri.replace(/^data:image\/png;base64,/, '');
        updateOverlay(base64);
      })
      .catch(e => console.warn('Overlay capture failed:', e));
  }, [overlayVisible, updateOverlay]);

  // Re-push overlay whenever score or visibility changes
  useEffect(() => {
    captureAndPushOverlay();
  }, [score, overlayVisible, captureAndPushOverlay]);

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
        },
      },
    ]);
  }, [stopStream, duration]);

  const handleStreamAgain = useCallback(async () => {
    setStreamEnded(false);
    setFinalDuration(0);
    // Re-attach the camera session so the preview is live again before GO LIVE.
    await startPreview();
  }, [startPreview]);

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
      {/* Camera Preview — fills the screen */}
      <CameraPreviewView style={StyleSheet.absoluteFill} />

      {/* ── TOP BAR ── */}
      <View style={[styles.topBar, {paddingLeft: insets.left + 12, paddingRight: insets.right + 12}]}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Text style={styles.backText}>{'← Setup'}</Text>
        </TouchableOpacity>

        <StreamStatusIndicator
          status={status}
          duration={duration}
          bitrate={bitrate}
          thermalThrottle={thermalThrottle}
        />

        <TouchableOpacity
          onPress={() => setOverlayVisible(v => !v)}
          style={styles.overlayToggle}>
          <Text style={styles.overlayToggleText}>
            {overlayVisible ? 'Hide OVL' : 'Show OVL'}
          </Text>
        </TouchableOpacity>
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
  overlayToggle: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
  },
  overlayToggleText: {color: '#fff', fontSize: 12, fontWeight: '600'},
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
