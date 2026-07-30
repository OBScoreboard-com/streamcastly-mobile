import React, {useCallback, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Modal,
  ScrollView,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import CameraPreviewView from './CameraPreviewView';
import {ensureStreamPermissions} from './permissions';
import useStreaming from './useStreaming';
import useCameraGestures from './useCameraGestures';
import {PlatformGlyph} from './platformIcons';
import {SPORTS, getSport} from './scoring';
import {ORIENTATION, ORIENTATION_META, videoDimensions, aspectFor} from './orientation';
import {DEFAULT_OVERLAY_POSITION} from './overlayPosition';
import {switchCamera, setTorch, getCameraCapabilities} from './StreamingBridge';
import {deriveLensStops, formatLens} from './cameraLenses';
import {listReadyDestinations, resolveIngest} from './destination';
import {prewarmYouTube} from './youtubeLive';
import {
  SEVERITY,
  worst,
  checkNetwork,
  checkAudio,
  checkBattery,
  checkThermal,
  readDeviceStatus,
  invalidateProbe,
} from './preflight';
import {getViewfinderPrefs, setViewfinderPref} from './viewfinderPrefs';
import {impactMedium, notifySuccess} from './haptics';
import {listTemplates} from '../templates/data';
import {getPreferences} from '../../utils/preferences';
import {
  LiveIcon,
  CheckIcon,
  SwitchCameraIcon,
  VideoIcon,
  SlidersIcon,
  FlashlightIcon,
  SignalIcon,
  MicIcon,
  BatteryIcon,
  ThermometerIcon,
  ChevronRightIcon,
  dialog,
} from '../../components/ui';
import styles from './GoLiveScreen.styles';

// GO LIVE — the app's master screen and its launch tab.
//
// Everything needed to start a broadcast is decided here, over a live camera
// preview, so the common path is: open app -> see the shot -> tap. Sport,
// orientation and destination are the only three decisions, and each is a
// single tap on this screen rather than a step in a wizard.
//
// THE RULE THIS SCREEN NOW KEEPS: the button says GO LIVE, so it goes live.
//
// It used to navigate to StreamSetup — an eight-section form ending in
// "CONTINUE TO CAMERA" — which meant the app's primary verb opened a
// questionnaire and then showed you the camera you were already looking at.
// Every professional broadcast tool works the other way round: the record
// button starts encoding, and configuration is a drawer you MAY open, never a
// gate you MUST pass. So this screen now resolves the ingest URL itself (see
// destination.js) and pushes straight to the live screen, which runs its own
// orientation notice and 3-2-1 countdown. StreamSetup is still one tap away
// behind "Advanced" for the cases that genuinely need teams, simulcast or a
// hand-tuned bitrate.
//
// The camera is live BEFORE any of that is settled, because framing the court
// is the thing you actually do first — and a black rectangle would make the
// screen feel like a form.
const RESOLUTIONS = {'720p': {width: 1280, height: 720}, '1080p': {width: 1920, height: 1080}};

// Breathing room above the frame guide and between it and the control panel.
const GUIDE_TOP_PAD = 10;
const GUIDE_BOTTOM_GAP = 12;

// How often the cheap device readings refresh while the tab is on screen.
const DEVICE_POLL_MS = 20_000;

export default function GoLiveScreen({navigation}) {
  const insets = useSafeAreaInsets();
  const {startPreview, stopStream} = useStreaming();
  // Held in refs so the camera effect below can depend on NOTHING.
  // useStreaming returns fresh function identities on most renders, and this
  // screen re-renders whenever the config effect resolves. With those functions
  // in the dependency array the focus effect re-runs on each one, and its
  // cleanup calls stopStream() — needlessly tearing the capture session down
  // and rebuilding it. Start on focus, stop on blur, nothing in between.
  //
  // (This was NOT the cause of the black preview — that was the camera view
  // having no layout box; see `camera` in the styles. Kept because the churn is
  // real regardless.)
  const previewFns = useRef({startPreview, stopStream});
  previewFns.current = {startPreview, stopStream};

  // HANDING THE CAMERA OVER, rather than tearing it down.
  //
  // The blur cleanup below calls stopStream() so the Streams tab and the live
  // screen can take the camera without contention. That is right for every
  // destination EXCEPT the live screen, which wants the camera immediately:
  // going there used to mean this screen destroyed the capture session in the
  // same tick that StreamScreen was bringing one up, and the two raced over a
  // single serial session queue. Losing that race stranded the live screen on
  // "Starting camera…".
  //
  // So when we navigate to Stream we leave the session running and let
  // StreamScreen adopt it. Its own startPreview then takes the already-running
  // fast path, which is also why the live screen now opens on a warm camera
  // instead of a cold start. Capture orientation is re-applied on a live
  // session by lockOrientation (App.js drives it off the route), so a portrait
  // preview handed into a landscape broadcast still rotates correctly.
  const handingOverRef = useRef(false);

  // Which control sheet is open: 'sport' | 'format' | 'destination' | null.
  const [sheet, setSheet] = useState(null);
  const [readinessOpen, setReadinessOpen] = useState(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraDenied, setCameraDenied] = useState(false);
  const [permsGranted, setPermsGranted] = useState(true);
  const [sport, setSport] = useState('padel');
  const [orientation, setOrientation] = useState(ORIENTATION.LANDSCAPE);
  const [destinations, setDestinations] = useState(undefined); // undefined = still checking
  const [destination, setDestination] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [streamCount, setStreamCount] = useState(null);
  const [preparing, setPreparing] = useState(false);

  // Camera hardware + toggles.
  const [caps, setCaps] = useState(null);
  const [torchOn, setTorchOn] = useState(false);

  // Pre-flight readings.
  const [network, setNetwork] = useState(null);
  const [deviceStatus, setDeviceStatus] = useState({});
  const [probing, setProbing] = useState(false);

  // The real content box: this screen sits inside the tab navigator, so the
  // window height includes a tab bar that is not ours to draw over. Measuring
  // the root is the only way to know what we actually have.
  const [root, setRoot] = useState({width: 0, height: 0});
  const [panelH, setPanelH] = useState(0);

  const sports = useMemo(
    () => Object.entries(SPORTS).map(([id, s]) => ({id, label: s.label})),
    [],
  );

  const resolution = RESOLUTIONS[prefs?.defaultResolution] || RESOLUTIONS['720p'];
  const dims = videoDimensions(resolution, orientation);
  const targetBitrate = prefs?.defaultBitrate ?? 2_500_000;

  const gestures = useCameraGestures({
    minZoom: caps?.minZoom ?? 1,
    maxZoom: Math.min(caps?.maxZoom ?? 5, 10),
  });
  const lensStops = useMemo(() => deriveLensStops(caps), [caps]);

  // ── Camera lifecycle ────────────────────────────────────────────────────
  // Live preview while this tab is focused; handed back when it isn't, so the
  // Streams tab and the live screen can take the camera without contention.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      // Re-arm on every focus: coming back from the live screen must once
      // again release the camera when the user leaves for a normal tab.
      handingOverRef.current = false;
      (async () => {
        const {granted} = await ensureStreamPermissions();
        if (cancelled) return;
        setPermsGranted(granted);
        if (!granted) {
          setCameraDenied(true);
          return;
        }
        try {
          await previewFns.current.startPreview();
          if (cancelled) return;
          setCameraReady(true);
          // Capabilities are only fully known once a device is attached.
          const c = await getCameraCapabilities();
          if (!cancelled && c) setCaps(c);
        } catch {
          if (!cancelled) setCameraDenied(true);
        }
      })();
      return () => {
        cancelled = true;
        setCameraReady(false);
        // The torch does not survive the session; make sure the UI agrees.
        setTorchOn(false);
        // Skip the teardown when the live screen is taking over — see
        // handingOverRef above.
        if (!handingOverRef.current) {
          previewFns.current.stopStream();
        }
      };
      // Intentionally empty: start on focus, stop on blur, and nothing else.
    }, []),
  );

  // ── Config ──────────────────────────────────────────────────────────────
  // Re-read on every focus: the user may have just added a destination in
  // Settings, and coming back to a stale "not configured" would be a lie.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const [p, vf] = await Promise.all([getPreferences(), getViewfinderPrefs()]);
        if (cancelled) return;
        setPrefs(p);

        // Last-used wins over the Settings default, which wins over padel.
        // A club that streamed badminton in portrait last Saturday should not
        // have to say so again this Saturday.
        const nextSport = SPORTS[vf.sport] ? vf.sport : SPORTS[p.defaultSport] ? p.defaultSport : 'padel';
        setSport(nextSport);
        if (vf.orientation === ORIENTATION.PORTRAIT || vf.orientation === ORIENTATION.LANDSCAPE) {
          setOrientation(vf.orientation);
        }

        const ready = await listReadyDestinations(vf.platform || p.defaultPlatform);
        if (cancelled) return;
        setDestinations(ready);
        setDestination(ready[0] ?? null);

        // Refresh an expiring YouTube token NOW, while the operator is still
        // framing the shot, so the GO LIVE press never pays for the sign-in
        // round trip. Fire-and-forget: failures surface properly at go-live.
        if (ready.some(d => d.platform.id === 'youtube')) {
          prewarmYouTube();
        }

        try {
          const rows = await listTemplates();
          if (!cancelled) setStreamCount(rows.length);
        } catch {
          if (!cancelled) setStreamCount(null);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  // ── Pre-flight ──────────────────────────────────────────────────────────
  // Device readings are cheap and local, so poll them. The bandwidth probe
  // uploads a megabyte, so it runs once per focus (cached for two minutes
  // inside preflight.js) and otherwise only when the user asks.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const readDevice = async () => {
        const s = await readDeviceStatus();
        if (!cancelled) setDeviceStatus(s);
      };
      readDevice();
      const id = setInterval(readDevice, DEVICE_POLL_MS);
      return () => {
        cancelled = true;
        clearInterval(id);
      };
    }, []),
  );

  const runProbe = useCallback(
    async (force = false) => {
      setProbing(true);
      try {
        const n = await checkNetwork(targetBitrate, {force});
        setNetwork(n);
      } finally {
        setProbing(false);
      }
    },
    [targetBitrate],
  );

  useFocusEffect(
    useCallback(() => {
      runProbe(false);
    }, [runProbe]),
  );

  const checks = useMemo(() => {
    const list = [];
    if (network) list.push(network);
    // Level is deliberately null: the mic is not attached during preview (see
    // checkAudio), so what we can honestly report here is permission, not
    // signal. Passing a fabricated level would put a red "Silent" on a
    // perfectly good setup.
    list.push(checkAudio(null, false, permsGranted));
    // Skip readings the device could not give us. An unknown row is not
    // actionable, and on a binary that predates getDeviceStatus it would pin
    // the summary dot to grey forever.
    if (deviceStatus.batteryLevel != null) {
      list.push(checkBattery(deviceStatus.batteryLevel, deviceStatus.batteryCharging));
    }
    const thermal = checkThermal(deviceStatus.thermalState);
    // "Cool" is not news. Only surface the device row when it has something to
    // say — a strip of permanent green ticks trains the eye to skip it.
    if (thermal.severity !== SEVERITY.OK) list.push(thermal);
    return list;
  }, [network, permsGranted, deviceStatus]);

  const overall = useMemo(() => worst(checks.map(c => c.severity)), [checks]);

  const configured = !!destination;
  const checking = destinations === undefined;

  // ── Frame guide geometry ────────────────────────────────────────────────
  // THE BROADCAST FRAME: the exact region of the sensor that will be encoded,
  // drawn over the preview. A phone screen is ~19.5:9, so a 16:9 stream crops
  // top and bottom and a 9:16 one crops the sides — without this the operator
  // frames a shot that isn't the shot. Everything outside it is dimmed and the
  // thirds grid sits inside it, so what you compose is what goes out.
  //
  // Derived from MEASURED layout, not constants. The previous version reserved
  // a hardcoded 360px for the panel and offset the frame by another 54px for a
  // top bar that no longer exists; on a large phone that left the guide
  // floating with ~170px of dead space beneath it, and in portrait format on a
  // small phone it collapsed the guide to 161px wide on a 375px screen.
  const guideTop = insets.top + GUIDE_TOP_PAD;
  const guideAvailH = Math.max(0, root.height - guideTop - panelH - GUIDE_BOTTOM_GAP);
  const aspect = aspectFor(orientation);
  const frameW = Math.min(root.width - 24, guideAvailH * aspect);
  const frameH = frameW / aspect;
  const frameTop = guideTop + Math.max(0, (guideAvailH - frameH) / 2);
  const frameLeft = (root.width - frameW) / 2;
  const frameReady = frameW > 0 && frameH > 0;

  // ── Actions ─────────────────────────────────────────────────────────────
  const handleFlip = useCallback(async () => {
    try {
      gestures.resetZoom();
      // Flipping to the front camera kills the torch — reflect that in the UI.
      setTorchOn(false);
      await switchCamera();
      const c = await getCameraCapabilities();
      if (c) setCaps(c);
    } catch (e) {
      dialog.alert('Switch failed', e?.message || 'Could not switch camera.');
    }
  }, [gestures]);

  const handleTorch = useCallback(() => {
    setTorchOn(on => {
      const next = !on;
      setTorch(next);
      return next;
    });
  }, []);

  const pickSport = useCallback(id => {
    setSport(id);
    setViewfinderPref('sport', id);
    setSheet(null);
  }, []);

  const pickOrientation = useCallback(o => {
    setOrientation(o);
    setViewfinderPref('orientation', o);
    setSheet(null);
  }, []);

  const pickDestination = useCallback(d => {
    setDestination(d);
    setViewfinderPref('platform', d.platform.id);
    setSheet(null);
  }, []);

  // Everything the live screen needs, assembled here rather than collected by a
  // form. Mirrors the payload StreamSetupScreen builds, minus the fields that
  // only a template or the advanced form can supply (teams, sponsors, custom
  // overlay stacks) — those default sensibly and stay editable live.
  const buildStreamParams = useCallback(
    ({rtmpUrl, watchUrl}) => ({
      rtmpUrl,
      watchUrl,
      streamConfig: {
        ...dims,
        fps: 30,
        bitrate: targetBitrate,
        adaptive: true,
        audioSampleRate: 44100,
        audioBitrate: 128000,
        secondaryUrls: [],
      },
      teamA: 'TEAM A',
      teamB: 'TEAM B',
      sport,
      streamType: 'sports',
      platform: destination?.platform.id,
      goldenPoint: prefs?.defaultGoldenPoint ?? false,
      setsToWin: prefs?.defaultSetsToWin ?? 2,
      sourceTemplateId: null,
      templateId: getSport(sport).defaultScoreboardId,
      scoreboardId: getSport(sport).defaultScoreboardId,
      overlayPosition: DEFAULT_OVERLAY_POSITION,
      overlays: null,
      scoringConfig: null,
      // Tell the live screen to run its own go-live ceremony (orientation
      // notice, then 3-2-1) the moment the camera is up, instead of waiting
      // for a second press of a button the user already pressed here.
      autoStart: true,
    }),
    [dims, targetBitrate, sport, destination, prefs],
  );

  const handleGoLive = useCallback(async () => {
    if (!configured) {
      navigation.navigate('StreamDestinations');
      return;
    }
    if (cameraDenied) {
      dialog.alert(
        'Camera access needed',
        'Stream Castly needs the camera and microphone to broadcast. Enable them in Settings, then come back.',
      );
      return;
    }
    if (preparing) return;

    setPreparing(true);
    impactMedium();
    try {
      // The network step: creates the YouTube broadcast / reads the Twitch key.
      // Seconds, and fallible — hence the button's own busy state rather than a
      // blocking spinner over the viewfinder.
      const ingest = await resolveIngest({
        platformId: destination.platform.id,
        auth: destination.auth,
        title: `${getSport(sport).label} — Stream Castly`,
        height: Math.min(dims.width, dims.height),
        fps: 30,
      });
      notifySuccess();
      // Set BEFORE navigating: the blur cleanup fires as part of this
      // transition, and it must already know not to kill the session.
      handingOverRef.current = true;
      // Deliberately NO orientation handling here: the push happens in
      // portrait like any other navigation, and the live screen rotates
      // ITSELF once its transition has ended (see the orientation-lock effect
      // in StreamScreen). Pre-rotating from here was tried and hit a
      // react-native-screens sizing bug — a screen pushed into an
      // already-landscape world gets portrait layout dimensions from Fabric.
      navigation.navigate('Stream', buildStreamParams(ingest));
    } catch (e) {
      dialog.alert(
        `${destination.platform.label} error`,
        e?.message || 'Could not prepare the broadcast. Check your connection and try again.',
      );
    } finally {
      setPreparing(false);
    }
  }, [
    configured, cameraDenied, preparing, destination, sport, dims,
    navigation, buildStreamParams,
  ]);

  // The escape hatch to the full form, carrying everything already decided so
  // it opens on confirmation rather than re-asking.
  const handleAdvanced = useCallback(() => {
    navigation.navigate('StreamSetup', {
      streamType: 'sports',
      sport,
      prefill: {
        sport,
        videoWidth: dims.width,
        videoHeight: dims.height,
        videoBitrate: targetBitrate,
        streamPlatform: destination?.platform.id,
      },
    });
  }, [navigation, sport, dims, targetBitrate, destination]);

  const ctaLabel = preparing ? 'PREPARING…' : configured ? 'GO LIVE' : 'CONNECT';

  return (
    <View
      style={styles.root}
      onLayout={e => {
        const {width, height} = e.nativeEvent.layout;
        setRoot({width, height});
      }}>
      {/* Full-bleed camera. It sits under everything: this screen is a
          viewfinder with controls on it, not a form with a preview in it.

          Mounted UNCONDITIONALLY, exactly as StreamScreen does. On iOS the
          native module posts `StreamingSessionReady` carrying the
          AVCaptureSession while startPreview runs, and the preview view
          attaches its layer when it receives it. Gating this behind
          `cameraReady` meant the view did not exist yet at that moment, missed
          the notification, and rendered black forever — on device only, since
          the Simulator has no camera to expose the difference. Never make the
          preview's existence depend on the call that hands it its session. */}
      <CameraPreviewView style={styles.camera} />

      {/* Gesture surface: tap anywhere to focus, pinch to zoom. Absolute so it
          covers the preview without taking part in layout, and it sits BELOW
          the controls in z-order so buttons still win a tap. */}
      <View
        style={styles.gestureLayer}
        onLayout={gestures.onLayout}
        {...gestures.panHandlers}
      />

      {gestures.reticle ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.reticle,
            {
              left: gestures.reticle.x - 34,
              top: gestures.reticle.y - 34,
              opacity: gestures.reticleOpacity,
            },
          ]}
        />
      ) : null}

      {/* Status is layered OVER the preview rather than replacing it, so the
          feed can appear underneath the moment the session attaches. */}
      {!cameraReady && (
        <View
          style={[
            styles.cameraFallback,
            // Only the denied state hides the feed. While merely waiting, the
            // scrim stays translucent so the picture shows through the instant
            // the session attaches, even if `cameraReady` lags behind it.
            cameraDenied ? styles.cameraFallbackDenied : styles.cameraFallbackWaiting,
          ]}
          pointerEvents="none">
          {cameraDenied ? (
            <>
              <Text style={styles.fallbackTitle}>Camera unavailable</Text>
              <Text style={styles.fallbackBody}>
                Allow camera and microphone access to see your shot here.
              </Text>
            </>
          ) : (
            <ActivityIndicator color="#F5F8FB" />
          )}
        </View>
      )}

      {/* Broadcast frame guide. Corner ticks rather than a full border so the
          eye reads it as a camera guide, not a UI box; thirds lines are hairline
          so they inform composition without competing with the subject. */}
      {frameReady && (
        <View style={styles.guideLayer} pointerEvents="none">
          <View
            style={[
              styles.frame,
              {width: frameW, height: frameH, top: frameTop, left: frameLeft},
            ]}>
            <View style={[styles.thirdV, styles.thirdVA]} />
            <View style={[styles.thirdV, styles.thirdVB]} />
            <View style={[styles.thirdH, styles.thirdHA]} />
            <View style={[styles.thirdH, styles.thirdHB]} />
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
            <Text style={styles.frameTag}>
              {ORIENTATION_META[orientation].ratio} · {Math.min(dims.width, dims.height)}p
            </Text>
          </View>
        </View>
      )}

      {/* Scrim top and bottom so white kit and bright courts never swallow the
          controls. Nothing else tints the feed — the operator is judging
          exposure off this. */}
      <View style={styles.scrimTop} pointerEvents="none" />

      {/* Camera rail — flip, torch and the real lens set, thumb-reachable on
          the right edge and clear of the frame guide. */}
      {frameReady && (
        <View style={[styles.rail, {top: frameTop + 8}]}>
          <TouchableOpacity
            onPress={handleFlip}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Switch camera"
            style={styles.railBtn}>
            <SwitchCameraIcon size={18} color="#F5F8FB" />
          </TouchableOpacity>

          {caps?.hasTorch ? (
            <TouchableOpacity
              onPress={handleTorch}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{selected: torchOn}}
              accessibilityLabel={torchOn ? 'Turn off torch' : 'Turn on torch'}
              style={[styles.railBtn, torchOn && styles.railBtnOn]}>
              <FlashlightIcon size={17} color={torchOn ? '#FFFFFF' : '#F5F8FB'} />
            </TouchableOpacity>
          ) : null}

          {lensStops.length > 1
            ? lensStops.map(f => {
                const on = Math.abs(gestures.zoom - f) < 0.05;
                return (
                  <TouchableOpacity
                    key={f}
                    onPress={() => gestures.applyZoom(f)}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityState={{selected: on}}
                    accessibilityLabel={`Zoom ${f}x`}
                    style={[styles.railBtn, on && styles.railBtnOn]}>
                    <Text style={[styles.railText, on && styles.railTextOn]}>{formatLens(f)}</Text>
                  </TouchableOpacity>
                );
              })
            : null}
        </View>
      )}

      {/* ── Bottom controls ── */}
      <View
        style={styles.bottom}
        onLayout={e => setPanelH(e.nativeEvent.layout.height)}>
        <ReadinessStrip
          checks={checks}
          overall={overall}
          probing={probing}
          expanded={readinessOpen}
          onToggle={() => setReadinessOpen(v => !v)}
          onRecheck={() => {
            invalidateProbe();
            runProbe(true);
          }}
        />

        {/* Compact status bar. Each chip states the CURRENT value and opens a
            sheet to change it — the screen shows what is set, not every way to
            set it. Permanent pickers cost a third of the viewfinder to answer
            questions the operator has usually already answered. */}
        <View style={styles.chipBar}>
          <ControlChip
            label={configured ? destination.platform.label : 'No destination'}
            caption="Destination"
            warn={!configured && !checking}
            busy={checking}
            glyph={
              configured ? <PlatformGlyph platform={destination.platform.id} size={16} /> : null
            }
            onPress={() => setSheet('destination')}
          />
          <ControlChip
            label={SPORTS[sport]?.label}
            caption="Sport"
            onPress={() => setSheet('sport')}
          />
          <ControlChip
            label={ORIENTATION_META[orientation].ratio}
            caption={prefs?.defaultResolution || '720p'}
            onPress={() => setSheet('format')}
          />
        </View>

        {/* Primary flanked by secondaries: the CTA keeps the centre and the
            full visual weight. */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('Templates')}
            accessibilityRole="button"
            accessibilityLabel="Saved streams"
            style={styles.sideBtn}>
            <VideoIcon size={20} color="#F5F8FB" />
            {streamCount ? (
              <View style={styles.sideBadge}>
                <Text style={styles.sideBadgeText}>{streamCount > 9 ? '9+' : streamCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.9}
            onPress={handleGoLive}
            disabled={preparing}
            accessibilityRole="button"
            accessibilityLabel={configured ? 'Go live' : 'Connect a destination'}
            accessibilityState={{disabled: preparing, busy: preparing}}
            style={[
              styles.cta,
              configured ? styles.ctaLive : styles.ctaSetup,
              preparing && styles.ctaBusy,
            ]}>
            {preparing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <LiveIcon size={20} color={configured ? '#FFFFFF' : '#0B0E13'} />
            )}
            <Text style={[styles.ctaText, !configured && !preparing && styles.ctaTextSetup]}>
              {ctaLabel}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleAdvanced}
            accessibilityRole="button"
            accessibilityLabel="Advanced setup"
            style={styles.sideBtn}>
            <SlidersIcon size={20} color="#F5F8FB" />
          </TouchableOpacity>
        </View>
      </View>

      <ControlSheet visible={sheet === 'sport'} title="Sport" onClose={() => setSheet(null)}>
        {sports.map(sp => (
          <SheetRow
            key={sp.id}
            label={sp.label}
            selected={sp.id === sport}
            onPress={() => pickSport(sp.id)}
          />
        ))}
      </ControlSheet>

      <ControlSheet visible={sheet === 'format'} title="Format" onClose={() => setSheet(null)}>
        {[ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT].map(o => {
          const d = videoDimensions(resolution, o);
          return (
            <SheetRow
              key={o}
              label={`${ORIENTATION_META[o].label} · ${ORIENTATION_META[o].ratio}`}
              sub={`${d.width}×${d.height} — ${ORIENTATION_META[o].blurb}`}
              selected={orientation === o}
              onPress={() => pickOrientation(o)}
            />
          );
        })}
        {orientation === ORIENTATION.LANDSCAPE ? (
          // The one thing the frame guide cannot deliver on: this tab is
          // portrait-locked, so a landscape broadcast is being framed on a
          // phone held upright. Say so rather than let the guide imply
          // otherwise.
          <Text style={styles.sheetNote}>
            Hold the phone sideways when you go live — the broadcast rotates,
            this screen doesn't.
          </Text>
        ) : null}
      </ControlSheet>

      <ControlSheet
        visible={sheet === 'destination'}
        title="Destination"
        onClose={() => setSheet(null)}>
        {destinations && destinations.length > 0 ? (
          destinations.map(d => (
            <SheetRow
              key={d.platform.id}
              label={d.platform.label}
              sub={
                d.account?.name
                  ? `Connected as ${d.account.name}`
                  : d.auth === 'oauth'
                  ? 'Connected'
                  : 'Using your saved stream key'
              }
              glyph={<PlatformGlyph platform={d.platform.id} size={18} />}
              selected={destination?.platform.id === d.platform.id}
              onPress={() => pickDestination(d)}
            />
          ))
        ) : (
          <Text style={styles.sheetNote}>
            No destination is connected yet. Connect YouTube or Twitch, or paste
            a custom RTMP URL.
          </Text>
        )}
        <SheetRow
          label="Manage destinations"
          sub="Connect an account, paste a key, or add a custom server"
          trailing={<ChevronRightIcon size={18} color="#8A97A5" />}
          onPress={() => {
            setSheet(null);
            navigation.navigate('StreamDestinations');
          }}
        />
      </ControlSheet>
    </View>
  );
}

// ── Readiness ─────────────────────────────────────────────────────────────
//
// Collapsed by default to a single line: a dot, a verdict, and the count of
// anything that needs attention. It is a pre-flight instrument, not a dashboard
// — an operator glances at it, and only opens it when the dot is not green.
const SEVERITY_COLOR = {
  [SEVERITY.OK]: '#3FB950',
  [SEVERITY.WARN]: '#F59E0B',
  [SEVERITY.BAD]: '#E5484D',
  [SEVERITY.UNKNOWN]: '#8A97A5',
};

const CHECK_ICON = {
  network: SignalIcon,
  audio: MicIcon,
  battery: BatteryIcon,
  thermal: ThermometerIcon,
};

function ReadinessStrip({checks, overall, probing, expanded, onToggle, onRecheck}) {
  const issues = checks.filter(c => c.severity === SEVERITY.WARN || c.severity === SEVERITY.BAD);
  const summary = probing
    ? 'Checking your setup…'
    : issues.length === 0
    ? 'Ready to broadcast'
    : issues.length === 1
    ? issues[0].detail || `${issues[0].label}: ${issues[0].value}`
    : `${issues.length} things to check before you go live`;

  return (
    <View style={styles.readiness}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{expanded}}
        accessibilityLabel={`Pre-flight: ${summary}`}
        style={styles.readinessHead}>
        {probing ? (
          <ActivityIndicator size="small" color="#8A97A5" />
        ) : (
          <View style={[styles.readinessDot, {backgroundColor: SEVERITY_COLOR[overall]}]} />
        )}
        <Text style={styles.readinessText} numberOfLines={1}>
          {summary}
        </Text>
        <Text style={styles.readinessToggle}>{expanded ? 'Hide' : 'Details'}</Text>
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.readinessBody}>
          {checks.map(c => {
            const Icon = CHECK_ICON[c.id];
            return (
              <View key={c.id} style={styles.readinessRow}>
                {Icon ? <Icon size={15} color={SEVERITY_COLOR[c.severity]} /> : null}
                <View style={styles.readinessRowText}>
                  <Text style={styles.readinessRowTitle}>
                    {c.label} — <Text style={{color: SEVERITY_COLOR[c.severity]}}>{c.value}</Text>
                  </Text>
                  {c.detail ? (
                    <Text style={styles.readinessRowDetail}>{c.detail}</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
          <TouchableOpacity
            onPress={onRecheck}
            disabled={probing}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.recheck}>
            <Text style={styles.recheckText}>
              {probing ? 'Testing…' : 'Re-test connection'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

// A status chip: states the current value, opens the sheet that changes it.
// Value first, label second — you read this to confirm, not to navigate.
function ControlChip({label, caption, glyph, warn, busy, onPress}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${caption}: ${label}`}
      style={[styles.chip, warn && styles.chipWarn]}>
      <View style={styles.chipTop}>
        {busy ? <ActivityIndicator size="small" color="#C5CFD9" /> : glyph}
        <Text style={[styles.chipValue, warn && styles.chipValueWarn]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={styles.chipCaption} numberOfLines={1}>
        {caption}
      </Text>
    </TouchableOpacity>
  );
}

// One sheet, three contents. A single presenter keeps the chrome, dismissal and
// safe-area handling in one place instead of three near-identical modals.
function ControlSheet({visible, title, onClose, children}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      // Every orientation the host allows. This screen is portrait today, but a
      // Modal silently fails to present in an orientation it does not list.
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.sheetRoot}>
        <TouchableOpacity activeOpacity={1} style={styles.sheetBackdrop} onPress={onClose} />
        <View style={[styles.sheet, {paddingBottom: Math.max(insets.bottom, 14)}]}>
          <View style={styles.grabber} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" hitSlop={10}>
              <Text style={styles.sheetDone}>Done</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            bounces={false}
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetScrollContent}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// A selectable row inside a sheet. Full-width targets beat a dense grid when
// the phone is already up and the user is one-handed.
function SheetRow({label, sub, glyph, trailing, selected, onPress}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole={trailing ? 'button' : 'radio'}
      accessibilityState={trailing ? undefined : {selected: !!selected}}
      style={[styles.sheetRow, selected && styles.sheetRowOn]}>
      {glyph}
      <View style={styles.sheetRowText}>
        <Text style={[styles.sheetRowLabel, selected && styles.sheetRowLabelOn]}>{label}</Text>
        {sub ? <Text style={styles.sheetRowSub}>{sub}</Text> : null}
      </View>
      {trailing ?? (selected ? <CheckIcon size={18} color="#4DABF7" /> : null)}
    </TouchableOpacity>
  );
}
