import React, {useState, useCallback, useMemo, useRef, useEffect} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  StyleSheet,
  Animated,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import ScoreboardPreview from '../../components/ScoreboardPreview';
import {measureUploadBps, classifyBandwidth} from './bandwidthCheck';
import useStreaming from './useStreaming';
import {DEFAULT_OVERLAY_POSITION} from './overlayPosition';
import {ensureStreamPermissions, showStreamPermissionAlert} from './permissions';
import {updateTemplateOverlay} from '../templates/data';
import styles from './StreamPreviewScreen.styles';
// Shared native view re-export. See CameraPreviewView.js for why both
// streaming screens import from there instead of calling
// requireNativeComponent themselves.
import CameraPreviewView from './CameraPreviewView';

// Width reserved for the right-hand control column (this screen is
// landscape-locked, so controls sit beside the preview, not under it).
const CONTROL_COL_W = 172;

const POSITION_LABEL = {
  'top-left': 'Top L', 'top-center': 'Top C', 'top-right': 'Top R',
  'bottom-left': 'Bot L', 'bottom-center': 'Bot C', 'bottom-right': 'Bot R',
};
const ALL_ANCHORS = Object.keys(POSITION_LABEL);

// Edge padding as a fraction of the frame — mirrors the native compositor
// (StreamingModule.swift padX=2%/padY=4%, and Android's TranslateTo) so the
// dragged on-screen overlay lands exactly where the burned-in one will.
const PAD_X_FRAC = 0.02;
const PAD_Y_FRAC = 0.04;

// Resting top-left translate for a given anchor, given frame + overlay size.
function anchorToXY(anchor, frame, ov) {
  const padX = frame.w * PAD_X_FRAC;
  const padY = frame.h * PAD_Y_FRAC;
  const x = anchor.endsWith('left')
    ? padX
    : anchor.endsWith('right')
    ? frame.w - ov.w - padX
    : (frame.w - ov.w) / 2;
  const y = anchor.startsWith('top') ? padY : frame.h - ov.h - padY;
  return {x, y};
}

// Which of the 6 anchors a dropped overlay-centre is closest to: horizontal
// thirds (left/center/right) × vertical halves (top/bottom).
function nearestAnchor(cx, cy, frame) {
  const col = cx < frame.w / 3 ? 'left' : cx < (2 * frame.w) / 3 ? 'center' : 'right';
  const row = cy < frame.h / 2 ? 'top' : 'bottom';
  return `${row}-${col}`;
}

export default function StreamPreviewScreen({route, navigation}) {
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  // Memoised so its identity stays stable across renders; the proceedToStream
  // useCallback below depends on the full bundle.
  const params = useMemo(() => route?.params || {}, [route?.params]);
  const {startPreview, stopStream} = useStreaming();

  const [position, setPosition] = useState(
    params.initialOverlayPosition || DEFAULT_OVERLAY_POSITION,
  );
  const [checkingBandwidth, setCheckingBandwidth] = useState(false);
  const [ovSize, setOvSize] = useState({w: 0, h: 0});
  const [ready, setReady] = useState(false);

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

  // ── Frame geometry ───────────────────────────────────────────────────────
  // A 16:9 broadcast frame on the left, sized to leave room for the control
  // column on the right. Keeping the preview boxed (rather than full-screen)
  // is what stops the draggable overlay from ever sitting on the controls.
  const padL = insets.left + 12;
  const padR = insets.right + 12;
  const padT = insets.top + 12;
  const padB = insets.bottom + 12;
  const availW = width - padL - padR - CONTROL_COL_W - 12;
  const availH = height - padT - padB;
  const frameW = Math.max(160, Math.min(availW, (availH * 16) / 9));
  const frameH = frameW * 9 / 16;
  const frame = {w: frameW, h: frameH};
  const scoreboardWidth = Math.max(130, Math.round(frameW * 0.42));

  // ── Drag state ───────────────────────────────────────────────────────────
  // Refs hold the latest geometry so the (stable) PanResponder closures read
  // current values without being re-created on every layout change.
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const ovRef = useRef(ovSize);
  ovRef.current = ovSize;
  const pan = useRef(new Animated.ValueXY()).current;
  const panValue = useRef({x: 0, y: 0});
  const initialised = useRef(false);

  useEffect(() => {
    const id = pan.addListener(v => {
      panValue.current = v;
    });
    return () => pan.removeListener(id);
  }, [pan]);

  // Place the overlay at its starting anchor once both frame and overlay have
  // been measured. Guarded so it runs only once (the frame is stable — this
  // screen is orientation-locked).
  useEffect(() => {
    if (initialised.current) return;
    if (!ovSize.w || !ovSize.h || !frameW) return;
    pan.setValue(anchorToXY(position, frame, ovSize));
    initialised.current = true;
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ovSize, frameW, frameH]);

  const snapTo = useCallback(
    anchor => {
      setPosition(anchor);
      Animated.spring(pan, {
        toValue: anchorToXY(anchor, frameRef.current, ovRef.current),
        useNativeDriver: false,
        friction: 8,
        tension: 80,
      }).start();
    },
    [pan],
  );

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,
      onPanResponderGrant: () => {
        pan.setOffset({x: panValue.current.x, y: panValue.current.y});
        pan.setValue({x: 0, y: 0});
      },
      onPanResponderMove: Animated.event([null, {dx: pan.x, dy: pan.y}], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: () => {
        pan.flattenOffset();
        const f = frameRef.current;
        const ov = ovRef.current;
        const x = Math.min(Math.max(panValue.current.x, 0), Math.max(0, f.w - ov.w));
        const y = Math.min(Math.max(panValue.current.y, 0), Math.max(0, f.h - ov.h));
        const anchor = nearestAnchor(x + ov.w / 2, y + ov.h / 2, f);
        setPosition(anchor);
        Animated.spring(pan, {
          toValue: anchorToXY(anchor, f, ov),
          useNativeDriver: false,
          friction: 8,
          tension: 80,
        }).start();
      },
    }),
  ).current;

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

  return (
    <View
      style={[
        styles.root,
        {paddingLeft: padL, paddingRight: padR, paddingTop: padT, paddingBottom: padB},
      ]}>
      {/* Left: the framed broadcast preview. Everything that gets burned into
          the stream lives inside this box, so it doubles as the drag bounds. */}
      <View style={styles.previewArea}>
        <View style={[styles.frame, {width: frameW, height: frameH}]}>
          <CameraPreviewView style={StyleSheet.absoluteFill} />

          {/* Faint anchor targets — show the 6 broadcast spots the overlay
              snaps to, and double as tap-to-place shortcuts. */}
          {ALL_ANCHORS.map(a => {
            const dot = anchorToXY(a, frame, {w: 18, h: 18});
            const active = a === position;
            return (
              <TouchableOpacity
                key={a}
                accessibilityRole="button"
                accessibilityLabel={`Place overlay ${POSITION_LABEL[a]}`}
                onPress={() => snapTo(a)}
                style={[
                  styles.anchorDot,
                  {left: dot.x, top: dot.y},
                  active && styles.anchorDotActive,
                ]}
              />
            );
          })}

          {/* The draggable overlay — same component the stream burns in. */}
          <Animated.View
            {...responder.panHandlers}
            onLayout={e => {
              const {width: w, height: h} = e.nativeEvent.layout;
              if (w && h && (w !== ovSize.w || h !== ovSize.h)) {
                setOvSize({w, h});
              }
            }}
            style={[
              styles.overlayDrag,
              {opacity: ready ? 1 : 0, transform: pan.getTranslateTransform()},
            ]}>
            <View style={styles.overlayHandle}>
              <ScoreboardPreview
                scoreboardId={params.scoreboardId}
                teamA={params.teamA}
                teamB={params.teamB}
                width={scoreboardWidth}
              />
            </View>
          </Animated.View>
        </View>
      </View>

      {/* Right: controls, in their own column so they never overlap the feed. */}
      <View style={[styles.controls, {width: CONTROL_COL_W}]}>
        <View style={styles.controlsTop}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Overlay</Text>
          </TouchableOpacity>
          <Text style={styles.title}>PREVIEW</Text>
          <Text style={styles.helper}>
            Drag the scoreboard onto the feed. It snaps to the nearest of six
            broadcast spots.
          </Text>
          <Text style={styles.posLabel}>Position · {POSITION_LABEL[position]}</Text>
        </View>

        <TouchableOpacity
          style={[styles.goLiveBtn, checkingBandwidth && styles.goLiveBtnBusy]}
          onPress={handleGoLive}
          disabled={checkingBandwidth}>
          <Text style={styles.goLiveBtnText}>
            {checkingBandwidth ? 'CHECKING…' : 'GO LIVE'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
