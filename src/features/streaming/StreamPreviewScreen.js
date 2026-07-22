import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import ScoreboardPreview from '../../components/ScoreboardPreview';
import CommonOverlayLayer from '../../components/overlays/CommonOverlayLayer';
import {COMMON_OVERLAYS} from '../../components/overlays';

// Show every overlay (incl. triggered ones) in the static preview.
const COMMON_TRIGGERS_ON = COMMON_OVERLAYS.reduce((m, o) => ({...m, [o.id]: true}), {});
import { measureUploadBps, classifyBandwidth } from './bandwidthCheck';
import useStreaming from './useStreaming';
import useMatchScore from './scoring/useMatchScore';
import { OverlayStackCanvas } from './overlays';
import { DEFAULT_OVERLAY_POSITION } from './overlayPosition';
import { ensureStreamPermissions, showStreamPermissionAlert } from './permissions';
import { updateTemplateOverlay } from '../templates/data';
import { SCOREBOARD_WIDTH_FRAC } from '../../components/overlays/catalog';
import { BackIcon, dialog } from '../../components/ui';
import styles from './StreamPreviewScreen.styles';
// Shared native view re-export. See CameraPreviewView.js for why both
// streaming screens import from there instead of calling
// requireNativeComponent themselves.
import CameraPreviewView from './CameraPreviewView';

// Width reserved for the right-hand control column (this screen is
// landscape-locked, so controls sit beside the preview, not under it).
const CONTROL_COL_W = 208;
// Height taken by the top-left back-button row (the stage sits below it).
const BACK_ROW_H = 52;

const POSITION_LABEL = {
  'top-left': 'Top Left', 'top-center': 'Top Center', 'top-right': 'Top Right',
  'bottom-left': 'Bottom Left', 'bottom-center': 'Bottom Center', 'bottom-right': 'Bottom Right',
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
  return { x, y };
}

// Which of the 6 anchors a dropped overlay-centre is closest to: horizontal
// thirds (left/center/right) × vertical halves (top/bottom).
function nearestAnchor(cx, cy, frame) {
  const col = cx < frame.w / 3 ? 'left' : cx < (2 * frame.w) / 3 ? 'center' : 'right';
  const row = cy < frame.h / 2 ? 'top' : 'bottom';
  return `${row}-${col}`;
}

export default function StreamPreviewScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Memoised so its identity stays stable across renders; the proceedToStream
  // useCallback below depends on the full bundle.
  const params = useMemo(() => route?.params || {}, [route?.params]);
  // Common streams have no draggable scoreboard — overlays are fixed-anchor.
  const isCommon = !!params.commonConfig;
  // Overlay-stack streams (streams redesign): the preview renders the SAME
  // full-frame stack canvas the live screen burns into the broadcast, fed the
  // sport's initial board — a true WYSIWYG of what viewers will see. No drag
  // (layer positions live in the stack, edited in the hub or live via TAKE).
  const hasStack = Array.isArray(params.overlays) && params.overlays.length > 0;
  const { startPreview, stopStream } = useStreaming();

  // Initial (0–0) board for the WYSIWYG stack preview, using the exact
  // scoring config the live screen will run with.
  const {board, display, state: score} = useMatchScore({
    sport: params.sport ?? 'padel',
    goldenPoint: params.scoringConfig?.goldenPoint ?? !!params.goldenPoint,
    setsToWin: params.scoringConfig?.setsToWin ?? params.setsToWin ?? 2,
    ...(params.scoringConfig?.pointsToWin ? {pointsToWin: params.scoringConfig.pointsToWin} : {}),
    ...(params.scoringConfig?.gamesToWin ? {gamesToWin: params.scoringConfig.gamesToWin} : {}),
    ...(params.scoringConfig?.initialServer ? {initialServer: params.scoringConfig.initialServer} : {}),
  });

  // 1 Hz tick so timed graphics (countdown, ticker) animate in the preview
  // just like they will on air.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!hasStack) return undefined;
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [hasStack]);

  const stackContext = useMemo(
    () => ({
      board,
      display,
      score,
      teamA: params.teamA,
      teamB: params.teamB,
      flagA: params.flagA,
      flagB: params.flagB,
      seedA: params.seedA,
      seedB: params.seedB,
      sponsors: params.sponsors || [],
      isCourtSwapped: false,
      tick,
      // Show triggered graphics too — the user is reviewing everything that
      // can appear on the broadcast.
      triggers: COMMON_TRIGGERS_ON,
      clock: '00:00',
    }),
    [board, display, score, params, tick],
  );

  const [position, setPosition] = useState(
    params.initialOverlayPosition || DEFAULT_OVERLAY_POSITION,
  );
  const [checkingBandwidth, setCheckingBandwidth] = useState(false);
  const [ovSize, setOvSize] = useState({ w: 0, h: 0 });
  const [ready, setReady] = useState(false);
  const dragOpacity = ready ? 1 : 0;
  const isNavigatingToStreamRef = useRef(false);

  // Own the camera only while this screen is focused. On push to Stream the
  // cleanup runs and hands the camera off; on pop back here it starts again.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      isNavigatingToStreamRef.current = false; // Reset when returning to this screen
      (async () => {
        const { granted, neverAskAgain } = await ensureStreamPermissions();
        if (cancelled) return;
        if (!granted) {
          showStreamPermissionAlert(neverAskAgain);
          return;
        }
        startPreview();
      })();
      return () => {
        cancelled = true;
        if (!isNavigatingToStreamRef.current) {
          stopStream();
        }
      };
    }, [startPreview, stopStream]),
  );

  // ── Frame geometry ───────────────────────────────────────────────────────
  const padL = insets.left + 16;
  const padR = insets.right + 16;
  const padT = insets.top + 14;
  const padB = insets.bottom + 14;
  const availW = width - padL - padR - CONTROL_COL_W - 16;
  const availH = height - padT - padB - BACK_ROW_H;
  const frameW = Math.max(160, Math.min(availW, (availH * 16) / 9));
  const frameH = frameW * 9 / 16;
  const frame = { w: frameW, h: frameH };
  // Same fraction the overlay compositor burns into the stream, so the dragged
  // preview is exactly the size it'll be live.
  const scoreboardWidth = Math.max(150, Math.round(frameW * SCOREBOARD_WIDTH_FRAC));

  // ── Drag state ───────────────────────────────────────────────────────────
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const ovRef = useRef(ovSize);
  ovRef.current = ovSize;
  const pan = useRef(new Animated.ValueXY()).current;
  const panValue = useRef({ x: 0, y: 0 });
  const initialised = useRef(false);

  useEffect(() => {
    const id = pan.addListener(v => {
      panValue.current = v;
    });
    return () => pan.removeListener(id);
  }, [pan]);

  // Place the overlay at its starting anchor once both frame and overlay have
  // been measured. Guarded so it runs only once.
  useEffect(() => {
    if (initialised.current) return;
    if (!ovSize.w || !ovSize.h || !frameW) return;
    pan.setValue(anchorToXY(position, frame, ovSize));
    initialised.current = true;
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ovSize, frameW, frameH]);

  // ── GO LIVE pulse ──────────────────────────────────────────────────────────
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1500, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] });
  const haloOpacity = pulse.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.55, 0, 0] });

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
        pan.setOffset({ x: panValue.current.x, y: panValue.current.y });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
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

  const persistChoiceToTemplate = useCallback(() => {
    if (!params.sourceTemplateId) return;
    updateTemplateOverlay(params.sourceTemplateId, {
      scoreboardId: params.scoreboardId,
      overlayPosition: position,
    }).catch(() => { });
  }, [params.sourceTemplateId, params.scoreboardId, position]);

  const proceedToStream = useCallback(() => {
    persistChoiceToTemplate();
    isNavigatingToStreamRef.current = true;
    navigation.navigate('Stream', {
      rtmpUrl: params.rtmpUrl,
      watchUrl: params.watchUrl,
      streamConfig: params.streamConfig,
      teamA: params.teamA,
      teamB: params.teamB,
      sport: params.sport,
      streamType: params.streamType,
      commonConfig: params.commonConfig,
      platform: params.platform,
      templateId: params.scoreboardId,
      overlayPosition: position,
      goldenPoint: params.goldenPoint,
      setsToWin: params.setsToWin,
      overlays: params.overlays,
      scoringConfig: params.scoringConfig,
      sourceTemplateId: params.sourceTemplateId,
      teamALogoUrl: params.teamALogoUrl,
      teamBLogoUrl: params.teamBLogoUrl,
      teamAColor: params.teamAColor,
      teamBColor: params.teamBColor,
      flagA: params.flagA,
      flagB: params.flagB,
      seedA: params.seedA,
      seedB: params.seedB,
      sponsors: params.sponsors,
      fromPreview: true,
    });
  }, [navigation, params, position, persistChoiceToTemplate]);

  const handleGoLive = useCallback(async () => {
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
      dialog.alert('Bandwidth Warning', msg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go Live Anyway', style: 'destructive', onPress: proceedToStream },
      ]);
      return;
    }

    proceedToStream();
  }, [params.streamConfig, proceedToStream]);

  return (
    <View
      style={[
        styles.root,
        { paddingLeft: padL, paddingRight: padR, paddingTop: padT, paddingBottom: padB },
      ]}>
      {/* Top-left back button on its own row; the stage sits below it. */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Back to overlay select">
          <BackIcon size={20} color="#F4F2EE" />
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {/* Left: the framed broadcast stage. Everything that gets burned into
          the stream lives inside this box, so it doubles as the drag bounds. */}
        <View style={styles.previewArea}>
          <View style={[styles.frame, { width: frameW, height: frameH }]}>
            <CameraPreviewView style={StyleSheet.absoluteFill} />

            {/* Cinematic vignette over the feed for depth. */}
            <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
              <Defs>
                <RadialGradient id="vignette" cx="50%" cy="46%" rx="75%" ry="75%">
                  <Stop offset="0" stopColor="rgba(0,0,0,0)" />
                  <Stop offset="0.7" stopColor="rgba(0,0,0,0)" />
                  <Stop offset="1" stopColor="rgba(0,0,0,0.5)" />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#vignette)" />
            </Svg>

            {/* The 6 broadcast spots — glow rings; the active one fills blue.
                Hidden for common streams (overlays are fixed-anchor) and for
                overlay-stack streams (layer positions live in the stack). */}
            {!isCommon && !hasStack && ALL_ANCHORS.map(a => {
              const dot = anchorToXY(a, frame, { w: 22, h: 22 });
              const active = a === position;
              return (
                <TouchableOpacity
                  key={a}
                  accessibilityRole="button"
                  accessibilityLabel={`Place overlay ${POSITION_LABEL[a]}`}
                  onPress={() => snapTo(a)}
                  style={[
                    styles.anchorDot,
                    { left: dot.x, top: dot.y },
                    active && styles.anchorDotActive,
                  ]}>
                  {active ? <View style={styles.anchorDotCore} /> : null}
                </TouchableOpacity>
              );
            })}

            {/* Common streams: fixed-anchor composited overlays, no drag. */}
            {isCommon ? (
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <CommonOverlayLayer
                  config={params.commonConfig}
                  tick={5}
                  triggers={COMMON_TRIGGERS_ON}
                  width={frameW}
                />
              </View>
            ) : hasStack ? (
              /* WYSIWYG: the identical full-frame canvas the live screen
                 composites into the stream, at the initial 0–0 board. */
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <OverlayStackCanvas
                  stack={params.overlays}
                  context={stackContext}
                  width={frameW}
                  fillParent
                  animated
                />
              </View>
            ) : (
              /* The draggable overlay — same component the stream burns in. */
              <Animated.View
                {...responder.panHandlers}
                onLayout={e => {
                  const { width: w, height: h } = e.nativeEvent.layout;
                  if (w && h && (w !== ovSize.w || h !== ovSize.h)) {
                    setOvSize({ w, h });
                  }
                }}
                style={[
                  styles.overlayDrag,
                  { opacity: dragOpacity, left: pan.x, top: pan.y },
                ]}>
                <View style={styles.overlayHandle}>
                  <ScoreboardPreview
                    scoreboardId={params.scoreboardId}
                    teamA={params.teamA}
                    teamB={params.teamB}
                    sport={params.sport}
                    flagA={params.flagA}
                    flagB={params.flagB}
                    seedA={params.seedA}
                    seedB={params.seedB}
                    sponsors={params.sponsors}
                    width={scoreboardWidth}
                  />
                </View>
              </Animated.View>
            )}
          </View>
        </View>

        {/* Right: a single cohesive control panel, matched to the frame height. */}
        <View style={[styles.panel, { width: CONTROL_COL_W, height: frameH }]}>
          <View>
            <Text style={styles.title}>
              {isCommon
                ? 'Review overlays'
                : hasStack
                  ? 'Preview your broadcast'
                  : 'Place your scoreboard'}
            </Text>
            <Text style={styles.subtitle}>
              {isCommon
                ? 'Your broadcast graphics are positioned automatically. Go live when ready.'
                : hasStack
                  ? 'This is exactly what viewers will see. Scores go live from the stream screen; overlays are editable on air.'
                  : 'Drag it onto the feed — it snaps to one of six broadcast positions.'}
            </Text>

            <View style={styles.divider} />

            {hasStack ? (
              <>
                <Text style={styles.panelLabel}>OVERLAYS</Text>
                <View style={styles.posChip}>
                  <View style={styles.posChipDot} />
                  <Text style={styles.posChipText}>
                    {`${params.overlays.filter(o => o.visible !== false).length} on air`}
                  </Text>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.panelLabel}>POSITION</Text>
                <View style={styles.posChip}>
                  <View style={styles.posChipDot} />
                  <Text style={styles.posChipText}>{POSITION_LABEL[position]}</Text>
                </View>
              </>
            )}
          </View>

          <TouchableOpacity
            style={[styles.goLiveBtn, checkingBandwidth && styles.goLiveBtnBusy]}
            onPress={handleGoLive}
            activeOpacity={0.85}
            disabled={checkingBandwidth}>
            {!checkingBandwidth ? (
              <View style={styles.liveDotWrap}>
                <Animated.View
                  style={[styles.liveHalo, { opacity: haloOpacity, transform: [{ scale: haloScale }] }]}
                />
                <View style={styles.liveDot} />
              </View>
            ) : null}
            <Text style={styles.goLiveBtnText}>
              {checkingBandwidth ? 'CHECKING…' : 'GO LIVE'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
