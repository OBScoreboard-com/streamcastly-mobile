import React, {useState, useCallback, useMemo} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import ScoreboardPreview from '../../components/ScoreboardPreview';
import {measureUploadBps, classifyBandwidth} from './bandwidthCheck';
import useStreaming from './useStreaming';
import {anchorStyle, DEFAULT_OVERLAY_POSITION} from './overlayPosition';
import {ensureStreamPermissions, showStreamPermissionAlert} from './permissions';
import {updateTemplateOverlay} from '../templates/data';
import styles from './StreamPreviewScreen.styles';
// Shared native view re-export. See CameraPreviewView.js for why both
// streaming screens import from there instead of calling
// requireNativeComponent themselves.
import CameraPreviewView from './CameraPreviewView';

const POSITIONS = [
  {id: 'top-left', label: 'Top L'},
  {id: 'top-center', label: 'Top C'},
  {id: 'top-right', label: 'Top R'},
  {id: 'bottom-left', label: 'Bot L'},
  {id: 'bottom-center', label: 'Bot C'},
  {id: 'bottom-right', label: 'Bot R'},
];

export default function StreamPreviewScreen({route, navigation}) {
  const insets = useSafeAreaInsets();
  // Memoised so its identity stays stable across renders; the proceedToStream
  // useCallback below depends on the full bundle.
  const params = useMemo(() => route?.params || {}, [route?.params]);
  const {startPreview, stopStream} = useStreaming();

  const [position, setPosition] = useState(
    params.initialOverlayPosition || DEFAULT_OVERLAY_POSITION,
  );
  const [checkingBandwidth, setCheckingBandwidth] = useState(false);

  // Own the camera only while this screen is focused. On push to Stream the
  // cleanup runs and hands the camera off; on pop back here it starts again.
  // This is required on Android because the native module holds a single
  // camera bound to one OpenGlView — without focus-based handoff, the camera
  // stays attached to the previous screen's view and the new screen renders
  // blank (or crashes when prepareVideo is called on a stale surface).
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const {granted, neverAskAgain} = await ensureStreamPermissions();
        if (cancelled) return;
        if (!granted) {
          showStreamPermissionAlert(neverAskAgain);
          return;
        }
        startPreview();
      })();
      return () => {
        cancelled = true;
        stopStream();
      };
    }, [startPreview, stopStream]),
  );

  // Persists the user's overlay + position choice back to the source template
  // so next time they fire up the template, the picker starts where they
  // left off. Fire-and-forget — saving the template should never block GO LIVE.
  const persistChoiceToTemplate = useCallback(() => {
    if (!params.sourceTemplateId) return;
    updateTemplateOverlay(params.sourceTemplateId, {
      scoreboardId: params.scoreboardId,
      overlayPosition: position,
    }).catch(() => {});
  }, [params.sourceTemplateId, params.scoreboardId, position]);

  const proceedToStream = useCallback(() => {
    persistChoiceToTemplate();
    navigation.navigate('Stream', {
      rtmpUrl: params.rtmpUrl,
      watchUrl: params.watchUrl,
      streamConfig: params.streamConfig,
      teamA: params.teamA,
      teamB: params.teamB,
      sport: params.sport,
      platform: params.platform,
      templateId: params.scoreboardId,
      overlayPosition: position,
      goldenPoint: params.goldenPoint,
      setsToWin: params.setsToWin,
      sourceTemplateId: params.sourceTemplateId,
      teamALogoUrl: params.teamALogoUrl,
      teamBLogoUrl: params.teamBLogoUrl,
      teamAColor: params.teamAColor,
      teamBColor: params.teamBColor,
    });
  }, [navigation, params, position, persistChoiceToTemplate]);

  const handleGoLive = useCallback(async () => {
    // Pre-flight bandwidth probe — same logic that used to live on
    // StreamSetup. Moved here so it runs at the actual point of commitment.
    setCheckingBandwidth(true);
    let measuredBps;
    try {
      measuredBps = await measureUploadBps();
    } finally {
      setCheckingBandwidth(false);
    }
    const verdict = classifyBandwidth(measuredBps, params.streamConfig?.bitrate);

    if (verdict === 'low' || verdict === 'borderline') {
      const measuredMbps = (measuredBps / 1_000_000).toFixed(1);
      const targetMbps = ((params.streamConfig?.bitrate ?? 0) / 1_000_000).toFixed(1);
      const msg =
        verdict === 'low'
          ? `Your upload speed (${measuredMbps} Mbps) is below the stream target (${targetMbps} Mbps). The stream is likely to stutter or disconnect.`
          : `Your upload speed (${measuredMbps} Mbps) is close to the stream target (${targetMbps} Mbps). The stream may stutter under load.`;
      Alert.alert('Bandwidth Warning', msg, [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Go Live Anyway', style: 'destructive', onPress: proceedToStream},
      ]);
      return;
    }

    proceedToStream();
  }, [params.streamConfig, proceedToStream]);

  const overlayAnchor = anchorStyle(position, insets);

  return (
    <View style={styles.root}>
      <CameraPreviewView style={StyleSheet.absoluteFill} />

      {/* Live overlay preview — same component the stream will burn in,
          positioned at the chosen anchor. */}
      <View pointerEvents="none" style={[styles.overlayAnchor, overlayAnchor]}>
        <ScoreboardPreview
          scoreboardId={params.scoreboardId}
          teamA={params.teamA}
          teamB={params.teamB}
          width={360}
        />
      </View>

      {/* Top bar — Back + breadcrumb. Translucent so it doesn't fight the
          camera feed for attention. */}
      <View style={[styles.topBar, {paddingLeft: insets.left + 12, paddingRight: insets.right + 12, paddingTop: insets.top + 6}]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Text style={styles.iconBtnText}>← Overlay</Text>
        </TouchableOpacity>
        <Text style={styles.title}>PREVIEW</Text>
        <View style={styles.iconBtn} />
      </View>

      {/* Position grid + GO LIVE — docked at the bottom. The grid mirrors
          the broadcast frame visually: top row = top of frame, etc. */}
      <View style={[styles.controlPanel, {paddingLeft: insets.left + 12, paddingRight: insets.right + 12, paddingBottom: insets.bottom + 12}]}>
        <Text style={styles.controlLabel}>OVERLAY POSITION</Text>
        <View style={styles.positionGrid}>
          {POSITIONS.map(p => {
            const active = p.id === position;
            return (
              <TouchableOpacity
                key={p.id}
                style={[styles.positionCell, active && styles.positionCellActive]}
                onPress={() => setPosition(p.id)}>
                <Text style={[styles.positionCellText, active && styles.positionCellTextActive]}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={[styles.goLiveBtn, checkingBandwidth && styles.goLiveBtnBusy]}
          onPress={handleGoLive}
          disabled={checkingBandwidth}>
          <Text style={styles.goLiveBtnText}>
            {checkingBandwidth ? 'CHECKING NETWORK…' : 'GO LIVE'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
