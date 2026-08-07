import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Image,
  useWindowDimensions,
} from 'react-native';
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TAB_BAR_SPACE} from '../../navigation/tabBarLayout';
import CameraPreviewView from './CameraPreviewView';
import {ensureStreamPermissions} from './permissions';
import useStreaming from './useStreaming';
import useCameraGestures from './useCameraGestures';
import useDeviceOrientation from './useDeviceOrientation';
import {PlatformGlyph} from './platformIcons';
import {SPORTS, getSport} from './scoring';
import {ORIENTATION, ORIENTATION_META, videoDimensions, aspectFor} from './orientation';
import {DEFAULT_OVERLAY_POSITION} from './overlayPosition';
import {switchCamera, setTorch, getCameraCapabilities} from './StreamingBridge';
import {deriveLensStops, formatLens} from './cameraLenses';
import CameraProStrip from './CameraProStrip';
import {listReadyDestinations, beginIngest} from './destination';
import {prewarmYouTube, listUpcomingBroadcasts} from './youtubeLive';
import {launchImageLibrary} from 'react-native-image-picker';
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
import {
  BITRATE_OPTIONS,
  RESOLUTION_OPTIONS,
  FPS_OPTIONS,
  QUALITY_OPTIONS,
  resolutionByLabel,
} from './qualityOptions';
import {impactMedium, notifySuccess} from './haptics';
import {getPreferences} from '../../utils/preferences';
import {
  LiveIcon,
  CheckIcon,
  SwitchCameraIcon,
  SlidersIcon,
  FlashlightIcon,
  SignalIcon,
  MicIcon,
  BatteryIcon,
  ThermometerIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  EditIcon,
  GlobeIcon,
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

// Breathing room above the frame guide and between it and the control panel.
// Top pad clears the floating Advanced button so the guide's corner ticks
// never collide with it.
const GUIDE_TOP_PAD = 58;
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

  // Which control sheet is open:
  // 'sport' | 'format' | 'destination' | 'title' | null.
  const [sheet, setSheet] = useState(null);
  const [readinessOpen, setReadinessOpen] = useState(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraDenied, setCameraDenied] = useState(false);
  const [permsGranted, setPermsGranted] = useState(true);
  const [sport, setSport] = useState('padel');
  // Format MODE: 'auto' (PRISM-style — the broadcast matches how the phone is
  // physically held at go-live) or an explicit orientation override.
  const [formatMode, setFormatMode] = useState('auto');
  const [destinations, setDestinations] = useState(undefined); // undefined = still checking
  const [destination, setDestination] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [preparing, setPreparing] = useState(false);

  // Camera hardware + toggles.
  const [caps, setCaps] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  // Camera Pro strip (manual EV / focus / white balance). cameraGen remounts
  // the strip after a flip, because flipping resets the device's own state.
  const [proOpen, setProOpen] = useState(false);
  const [cameraGen, setCameraGen] = useState(0);

  // Format & Quality — per-stream encode settings, remembered silently between
  // sessions (viewfinderPrefs) and seeded from the Settings defaults the first
  // time. PRISM-style: the chip states the current value, the sheet changes it.
  const [resLabel, setResLabel] = useState('720p');
  const [fps, setFps] = useState(30);
  const [bitrate, setBitrate] = useState(2_500_000);
  const [adaptive, setAdaptive] = useState(true);
  const [recordLocally, setRecordLocally] = useState(false);

  // Broadcast title. Empty string = use the generated default; the operator's
  // override lives only for this session (a stale "Semifinal!" title reused a
  // week later would be worse than the default).
  const [titleOverride, setTitleOverride] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  // YouTube broadcast metadata (PRISM's per-platform details sheet):
  // description, privacy, optional custom thumbnail, and the option to attach
  // to a broadcast already scheduled in YouTube Studio instead of creating one.
  const [ytDescription, setYtDescription] = useState('');
  const [ytPrivacy, setYtPrivacy] = useState('public');
  const [ytThumbnailUri, setYtThumbnailUri] = useState(null);
  const [ytSchedules, setYtSchedules] = useState(null); // null = not loaded
  const [ytSchedulesLoading, setYtSchedulesLoading] = useState(false);
  const [ytSelectedBroadcast, setYtSelectedBroadcast] = useState(null);
  // Which mode the details sheet shows: create a fresh broadcast, or stream
  // into one scheduled in YouTube Studio. An explicit switch — mixing both on
  // one scroll was confusing operators.
  const [detailsTab, setDetailsTab] = useState('new'); // 'new' | 'scheduled'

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

  // Physical hold, from the raw sensor (works with the system rotation lock
  // on). Only sensed while this tab is focused.
  const isFocused = useIsFocused();
  const device = useDeviceOrientation(isFocused);

  // The EFFECTIVE broadcast orientation everything downstream renders and
  // encodes: in Auto mode it follows the hold live (the frame guide flips as
  // the phone turns); a manual override pins it.
  const orientation =
    formatMode === 'auto'
      ? device.isLandscape
        ? ORIENTATION.LANDSCAPE
        : ORIENTATION.PORTRAIT
      : formatMode;

  // Which SIDE the live screen locks to (and the encoder captures in) — a
  // landscape broadcast follows the hand that holds it, so the console comes
  // up right-side-up whichever way round the phone is.
  const interfaceOrientation =
    orientation === ORIENTATION.PORTRAIT
      ? 'portrait'
      : device.orientation.startsWith('landscape')
      ? device.orientation
      : 'landscape-right';

  const resolution = resolutionByLabel(resLabel);
  const dims = videoDimensions(resolution, orientation);
  const targetBitrate = bitrate;

  const defaultTitle = `${getSport(sport).label} — Stream Castly`;
  const streamTitle = titleOverride.trim() || defaultTitle;
  const isYouTube = destination?.platform.id === 'youtube';
  // Selecting a scheduled broadcast pre-fills the editable fields (see
  // pickYtBroadcast), so the field values are always what will go out.
  const shownTitle = streamTitle;

  const gestures = useCameraGestures({
    minZoom: caps?.minZoom ?? 1,
    maxZoom: Math.min(caps?.maxZoom ?? 5, 10),
  });
  const lensStops = useMemo(() => deriveLensStops(caps), [caps]);

  // Counter-rotate the control glyphs so they stay upright in the operator's
  // hands while the layout itself stays portrait — exactly what the iOS
  // Camera app does instead of rotating its whole UI.
  const glyphRotation =
    device.orientation === 'landscape-right'
      ? '90deg'
      : device.orientation === 'landscape-left'
      ? '-90deg'
      : '0deg';
  const glyphRot = {transform: [{rotate: glyphRotation}]};

  // ── Camera lifecycle ────────────────────────────────────────────────────
  // Live preview while this tab is focused; handed back when it isn't, so the
  // Streams tab and the live screen can take the camera without contention.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      // Re-arm on every focus: coming back from the live screen must once
      // again release the camera when the user leaves for a normal tab.
      handingOverRef.current = false;
      // Clear the press-acknowledgement state left on by handleGoLive (it
      // persists through the push so the button never looks dead).
      setPreparing(false);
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
        if (
          vf.orientation === ORIENTATION.PORTRAIT ||
          vf.orientation === ORIENTATION.LANDSCAPE ||
          vf.orientation === 'auto'
        ) {
          setFormatMode(vf.orientation);
        }

        // Quality: what the viewfinder last used, else the Settings default.
        setResLabel(vf.resolution || p.defaultResolution || '720p');
        setFps(parseInt(vf.fps, 10) || 30);
        setBitrate(parseInt(vf.bitrate, 10) || p.defaultBitrate || 2_500_000);
        setAdaptive(vf.adaptive !== '0');
        setRecordLocally(vf.recordLocally === '1');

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

  // One caption under the broadcast title: where it goes and how it's shared.
  const privacyLabel =
    {public: 'Public', unlisted: 'Unlisted', private: 'Private'}[ytPrivacy] || 'Public';
  const destCaption = checking
    ? 'Checking destinations…'
    : !configured
    ? 'Tap to connect a destination'
    : isYouTube && ytSelectedBroadcast
    ? `${destination.platform.label} · Scheduled broadcast`
    : isYouTube
    ? `${destination.platform.label} · ${privacyLabel}`
    : destination.account?.name
    ? `${destination.platform.label} · ${destination.account.name}`
    : destination.platform.label;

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
      setCameraGen(g => g + 1);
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

  // Keeps the sheet open: format and quality are adjusted together, and the
  // choice is visible immediately on the chips (and on the frame guide).
  const pickOrientation = useCallback(o => {
    setFormatMode(o);
    setViewfinderPref('orientation', o);
  }, []);

  const pickDestination = useCallback(d => {
    setDestination(d);
    setViewfinderPref('platform', d.platform.id);
    // A scheduled broadcast belongs to a YouTube account; it can't follow a
    // destination change. Clearing it also resets the pre-filled fields.
    setYtSelectedBroadcast(prev => {
      if (prev) {
        setTitleOverride('');
        setTitleDraft('');
        setYtDescription('');
        setYtPrivacy('public');
      }
      return null;
    });
    setSheet(null);
  }, []);

  const loadYtSchedules = useCallback(async () => {
    setYtSchedulesLoading(true);
    try {
      const items = await listUpcomingBroadcasts();
      setYtSchedules(items);
    } catch {
      setYtSchedules([]);
    } finally {
      setYtSchedulesLoading(false);
    }
  }, []);

  const pickYtThumbnail = useCallback(async () => {
    try {
      const res = await launchImageLibrary({mediaType: 'photo', selectionLimit: 1});
      const uri = res?.assets?.[0]?.uri;
      if (uri) setYtThumbnailUri(uri);
    } catch {}
  }, []);

  // Selecting a scheduled broadcast loads ITS metadata into the editors —
  // whatever the fields say at go-live is what gets written back to it.
  // Deselecting returns the fields to their defaults so a schedule's title
  // can't leak into a fresh broadcast.
  const pickYtBroadcast = useCallback(b => {
    setYtSelectedBroadcast(b);
    if (b) {
      setTitleOverride(b.title);
      setTitleDraft(b.title);
      setYtDescription(b.description || '');
      setYtPrivacy(b.privacy || 'public');
    } else {
      setTitleOverride('');
      setTitleDraft('');
      setYtDescription('');
      setYtPrivacy('public');
    }
  }, []);

  // Quality rows keep the sheet open — the operator usually adjusts more than
  // one of them, and the rows show their selection state immediately.
  const pickResolution = useCallback(label => {
    setResLabel(label);
    setViewfinderPref('resolution', label);
  }, []);

  const pickFps = useCallback(value => {
    setFps(value);
    setViewfinderPref('fps', value);
  }, []);

  const pickBitrate = useCallback(value => {
    setBitrate(value);
    setViewfinderPref('bitrate', value);
  }, []);

  const pickAdaptive = useCallback(value => {
    setAdaptive(value);
    setViewfinderPref('adaptive', value ? '1' : '0');
  }, []);

  const pickRecordLocally = useCallback(value => {
    setRecordLocally(value);
    setViewfinderPref('recordLocally', value ? '1' : '0');
  }, []);

  const openTitleSheet = useCallback(() => {
    setTitleDraft(titleOverride);
    setDetailsTab(ytSelectedBroadcast ? 'scheduled' : 'new');
    setSheet('title');
    // Load the Studio schedules once per session, lazily, only when the sheet
    // can actually show them.
    if (destination?.platform.id === 'youtube' && ytSchedules === null) {
      loadYtSchedules();
    }
  }, [titleOverride, ytSelectedBroadcast, destination, ytSchedules, loadYtSchedules]);

  const commitTitle = useCallback(() => {
    setTitleOverride(titleDraft);
    setSheet(null);
  }, [titleDraft]);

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
        fps,
        bitrate: targetBitrate,
        adaptive,
        recordLocally,
        audioSampleRate: 44100,
        audioBitrate: 128000,
        secondaryUrls: [],
      },
      broadcastTitle: shownTitle,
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
      // An EMPTY stack (not null): stack-mode is what gives the live screen
      // its overlay manager (add/remove/reorder, the Add-Overlay library,
      // Program/Preview + TAKE) — null meant quick-start broadcasts had no
      // way to add overlays at all. Deliberately empty rather than seeding
      // the default scoreboard: a quick-start begins as a clean camera feed
      // and the operator adds exactly the graphics they want.
      overlays: [],
      scoringConfig: null,
      // Tell the live screen to run its own go-live ceremony (orientation
      // notice, then 3-2-1) the moment the camera is up, instead of waiting
      // for a second press of a button the user already pressed here.
      autoStart: true,
    }),
    [dims, targetBitrate, fps, adaptive, recordLocally, shownTitle, sport, destination, prefs],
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
      // PIPELINED: the network step (create the YouTube broadcast / read the
      // Twitch key) is kicked off but NOT awaited. The live screen collects
      // it via takePendingIngest() and resolves it under its orientation
      // notice + 3-2-1 ceremony — the seconds the operator watches anyway.
      // Waiting here meant a 5–15s "PREPARING…" freeze before anything moved.
      beginIngest({
        platformId: destination.platform.id,
        auth: destination.auth,
        title: streamTitle,
        description: ytDescription,
        privacy: ytPrivacy,
        existingBroadcastId: isYouTube ? ytSelectedBroadcast?.id ?? null : null,
        thumbnailUri: isYouTube ? ytThumbnailUri : null,
        height: Math.min(dims.width, dims.height),
        fps,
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
      navigation.navigate('Stream', {
        ...buildStreamParams({rtmpUrl: null, watchUrl: null}),
        // Which way the live screen locks (side-aware for landscape) — with
        // Auto format this equals how the phone is ALREADY held, so the lock
        // rotates nothing the user can see.
        interfaceOrientation,
        ingestPending: true,
      });
      // NOTE: `preparing` is deliberately NOT reset here. It stays on until
      // this screen blurs (the focus effect below re-arms it), so the button
      // acknowledges the press for however long the push takes instead of
      // looking dead.
    } catch (e) {
      setPreparing(false);
      throw e;
    }
  }, [
    configured, cameraDenied, preparing, destination, streamTitle, fps, dims,
    isYouTube, ytDescription, ytPrivacy, ytSelectedBroadcast, ytThumbnailUri,
    interfaceOrientation, navigation, buildStreamParams,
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
        videoFps: fps,
        adaptive,
        streamPlatform: destination?.platform.id,
        // Same contract as the quick GO LIVE path: an EMPTY stack, not null.
        // null selects the legacy single-scoreboard path, which resolves a
        // default board and burns it in unasked; [] is a clean feed the
        // operator adds graphics to live.
        overlays: [],
      },
    });
  }, [navigation, sport, dims, targetBitrate, fps, adaptive, destination]);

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

      {/* Advanced setup — the escape hatch to the full form (teams, simulcast,
          hand-tuned encode). A quiet corner control: everything the common
          path needs lives in the broadcast card below. */}
      <TouchableOpacity
        onPress={handleAdvanced}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Advanced setup"
        style={[styles.topBtn, {top: insets.top + 8}]}>
        <View style={glyphRot}>
          <SlidersIcon size={18} color="#F5F8FB" />
        </View>
      </TouchableOpacity>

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
            <View style={glyphRot}>
              <SwitchCameraIcon size={18} color="#F5F8FB" />
            </View>
          </TouchableOpacity>

          {caps?.hasTorch ? (
            <TouchableOpacity
              onPress={handleTorch}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{selected: torchOn}}
              accessibilityLabel={torchOn ? 'Turn off torch' : 'Turn on torch'}
              style={[styles.railBtn, torchOn && styles.railBtnOn]}>
              <View style={glyphRot}>
                <FlashlightIcon size={17} color={torchOn ? '#FFFFFF' : '#F5F8FB'} />
              </View>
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
                    <Text style={[styles.railText, on && styles.railTextOn, glyphRot]}>
                      {formatLens(f)}
                    </Text>
                  </TouchableOpacity>
                );
              })
            : null}

          <TouchableOpacity
            onPress={() => setProOpen(v => !v)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityState={{expanded: proOpen}}
            accessibilityLabel="Manual camera controls"
            style={[styles.railBtn, proOpen && styles.railBtnOn]}>
            <Text style={[styles.railText, proOpen && styles.railTextOn, glyphRot]}>PRO</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── Bottom controls ── */}
      <View
        style={[
          styles.bottom,
          // The tab bar FLOATS (absolutely positioned pill), so unlike the old
          // docked bar it reserves no layout space — `bottom: 0` now means the
          // true screen edge, and the pill would sit on top of the GO LIVE
          // button. Reserve its footprint here instead.
          {paddingBottom: TAB_BAR_SPACE + Math.max(insets.bottom, 10)},
        ]}
        onLayout={e => setPanelH(e.nativeEvent.layout.height)}>
        {proOpen ? <CameraProStrip key={cameraGen} caps={caps} /> : null}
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

        {/* The broadcast card — ONE surface stating everything that will go
            out: where (destination + account/privacy), what it's called, and
            the technical spec. Each region opens the sheet that changes it.
            Replaces the old title-box + three bordered chips, which stacked
            four competing surfaces and buried the camera. */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSheet('destination')}
              accessibilityRole="button"
              accessibilityLabel={`Destination: ${destCaption}. Change`}
              style={styles.destTap}>
              <View style={[styles.destTile, !configured && !checking && styles.destTileWarn]}>
                {checking ? (
                  <ActivityIndicator size="small" color="#8A97A5" />
                ) : configured ? (
                  <PlatformGlyph platform={destination.platform.id} size={20} />
                ) : (
                  <GlobeIcon size={18} color="#F59E0B" />
                )}
              </View>
              <View style={styles.cardHeaderText}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {shownTitle}
                </Text>
                <Text
                  style={[
                    styles.cardCaption,
                    !configured && !checking && styles.cardCaptionWarn,
                  ]}
                  numberOfLines={1}>
                  {destCaption}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={openTitleSheet}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Edit broadcast details"
              style={styles.cardEdit}>
              <EditIcon size={15} color="#C5CFD9" />
            </TouchableOpacity>
          </View>

          <View style={styles.cardDivider} />

          <View style={styles.specRow}>
            <SpecCell
              value={SPORTS[sport]?.label}
              caption="Sport"
              onPress={() => setSheet('sport')}
            />
            <SpecCell
              value={
                formatMode === 'auto'
                  ? `Auto · ${ORIENTATION_META[orientation].ratio}`
                  : ORIENTATION_META[orientation].ratio
              }
              caption="Format"
              onPress={() => setSheet('format')}
            />
            <SpecCell
              value={`${resLabel} · ${fps}fps`}
              caption="Quality"
              onPress={() => setSheet('format')}
            />
          </View>
        </View>

        {/* One primary action, full width. The saved-streams shortcut this row
            used to carry is the Streams tab; Advanced moved to the top corner. */}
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

      <ControlSheet
        visible={sheet === 'format'}
        title="Format & quality"
        onClose={() => setSheet(null)}>
        {/* Chip groups, one line per decision — the old build stacked 13
            full-width rows here and the sheet became a scroll marathon. */}
        <Text style={styles.sheetSection}>Orientation</Text>
        <ChipGroup
          options={[
            {value: 'auto', label: 'Auto'},
            ...[ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT].map(o => ({
              value: o,
              label: `${ORIENTATION_META[o].label} ${ORIENTATION_META[o].ratio}`,
            })),
          ]}
          selected={formatMode}
          onSelect={pickOrientation}
        />
        <Text style={styles.sheetNote}>
          {formatMode === 'auto'
            ? `Matches how you're holding the phone — right now that's ` +
              `${ORIENTATION_META[orientation].label.toLowerCase()} ` +
              `${ORIENTATION_META[orientation].ratio}. Works even with the ` +
              `system rotation lock on.`
            : orientation === ORIENTATION.LANDSCAPE
            ? "Hold the phone sideways when you go live — the broadcast " +
              "rotates, this screen doesn't."
            : ORIENTATION_META[ORIENTATION.PORTRAIT].blurb}
        </Text>

        <Text style={styles.sheetSection}>Resolution</Text>
        <ChipGroup
          options={RESOLUTION_OPTIONS.map(r => ({value: r.label, label: r.label}))}
          selected={resLabel}
          onSelect={pickResolution}
        />

        <Text style={styles.sheetSection}>Frame rate</Text>
        <ChipGroup
          options={FPS_OPTIONS.map(f => ({value: f.value, label: f.label}))}
          selected={fps}
          onSelect={pickFps}
        />

        <Text style={styles.sheetSection}>Bitrate</Text>
        <ChipGroup
          options={BITRATE_OPTIONS.map(b => ({value: b.value, label: b.label}))}
          selected={bitrate}
          onSelect={pickBitrate}
        />

        <Text style={styles.sheetSection}>Rate control</Text>
        <ChipGroup
          options={QUALITY_OPTIONS.map(q => ({value: q.value, label: q.label}))}
          selected={adaptive}
          onSelect={pickAdaptive}
        />
        <Text style={styles.sheetNote}>
          {QUALITY_OPTIONS.find(q => q.value === adaptive)?.sublabel}
        </Text>

        <Text style={styles.sheetSection}>Recording</Text>
        <SheetRow
          label="Save video after streaming"
          sub="Keep a local copy of the broadcast in your photo library"
          selected={recordLocally}
          onPress={() => pickRecordLocally(!recordLocally)}
        />
      </ControlSheet>

      <ControlSheet
        visible={sheet === 'title'}
        title="Broadcast details"
        onClose={commitTitle}>
        {/* Two explicit modes instead of one long mixed scroll: either this
            go-live creates a fresh broadcast, or it streams into (and edits)
            one already scheduled in YouTube Studio. */}
        {isYouTube ? (
          <View style={styles.segmentBar}>
            <SegmentBtn
              label="New stream"
              on={detailsTab === 'new'}
              onPress={() => {
                setDetailsTab('new');
                if (ytSelectedBroadcast) pickYtBroadcast(null);
              }}
            />
            <SegmentBtn
              label="Scheduled"
              on={detailsTab === 'scheduled'}
              onPress={() => {
                setDetailsTab('scheduled');
                if (ytSchedules === null) loadYtSchedules();
              }}
            />
          </View>
        ) : null}

        {isYouTube && detailsTab === 'scheduled' ? (
          <>
            {ytSchedulesLoading ? (
              <View style={styles.sheetBusyRow}>
                <ActivityIndicator size="small" color="#8A97A5" />
                <Text style={styles.sheetNote}>Loading your schedules…</Text>
              </View>
            ) : (ytSchedules || []).length === 0 ? (
              <Text style={styles.sheetNote}>
                Nothing scheduled on this channel. Plan a broadcast in YouTube
                Studio and it will appear here — or switch to New stream.
              </Text>
            ) : (
              <>
                <Text style={styles.sheetNote}>
                  Pick the Studio broadcast to stream into. You can adjust its
                  details below — changes are saved to it when you go live.
                </Text>
                {(ytSchedules || []).map(b => (
                  <SheetRow
                    key={b.id}
                    label={b.title}
                    sub={
                      b.scheduledStartTime
                        ? new Date(b.scheduledStartTime).toLocaleString()
                        : b.privacy
                    }
                    selected={ytSelectedBroadcast?.id === b.id}
                    onPress={() => pickYtBroadcast(b)}
                  />
                ))}
              </>
            )}
          </>
        ) : null}

        {/* The editable fields. In New-stream mode they define the broadcast
            to create; in Scheduled mode they appear once a broadcast is
            picked, pre-filled with its current values. */}
        {!isYouTube || detailsTab === 'new' || ytSelectedBroadcast ? (
          <>
            <Text style={styles.sheetSection}>Title</Text>
            <BottomSheetTextInput
              value={titleDraft}
              onChangeText={setTitleDraft}
              placeholder={defaultTitle}
              placeholderTextColor="#5C6773"
              returnKeyType="done"
              onSubmitEditing={commitTitle}
              maxLength={100}
              style={styles.titleInput}
              accessibilityLabel="Broadcast title"
            />
            {isYouTube ? (
              <>
                <Text style={styles.sheetSection}>Description</Text>
                <BottomSheetTextInput
                  value={ytDescription}
                  onChangeText={setYtDescription}
                  placeholder="Optional — shown under the video on YouTube"
                  placeholderTextColor="#5C6773"
                  multiline
                  maxLength={5000}
                  style={[styles.titleInput, styles.descInput]}
                  accessibilityLabel="Broadcast description"
                />

                <Text style={styles.sheetSection}>Privacy</Text>
                <ChipGroup
                  options={[
                    {value: 'public', label: 'Public'},
                    {value: 'unlisted', label: 'Unlisted'},
                    {value: 'private', label: 'Private'},
                  ]}
                  selected={ytPrivacy}
                  onSelect={setYtPrivacy}
                />
                <Text style={styles.sheetNote}>
                  {ytPrivacy === 'public'
                    ? 'Anyone can find and watch.'
                    : ytPrivacy === 'unlisted'
                    ? 'Only people with the link can watch.'
                    : 'Only you and accounts you choose can watch.'}
                </Text>

                <Text style={styles.sheetSection}>Thumbnail</Text>
                <SheetRow
                  label={ytThumbnailUri ? 'Change thumbnail' : 'Add a custom thumbnail'}
                  sub="Needs a verified YouTube channel to apply"
                  glyph={
                    ytThumbnailUri ? (
                      <Image source={{uri: ytThumbnailUri}} style={styles.thumbPreview} />
                    ) : null
                  }
                  trailing={<ChevronRightIcon size={18} color="#8A97A5" />}
                  onPress={pickYtThumbnail}
                />
                {ytThumbnailUri ? (
                  <SheetRow
                    label="Remove thumbnail"
                    trailing={<View />}
                    onPress={() => setYtThumbnailUri(null)}
                  />
                ) : null}
              </>
            ) : (
              <Text style={styles.sheetNote}>
                Shown as the stream title on your destination. Leave empty to
                use the default.
              </Text>
            )}
          </>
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
                d.auth === 'oauth'
                  ? d.account?.name
                    ? `Connected as ${d.account.name}`
                    : 'Connected'
                  : d.account?.name
                  ? `${d.account.name} · saved`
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
    <View style={[styles.readiness, expanded && styles.readinessExpanded]}>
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

// A spec cell: states the current value over its field name, opens the sheet
// that changes it.
function SpecCell({value, caption, onPress}) {
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${caption}: ${value}. Change`}
      style={styles.specCell}>
      <Text style={styles.specValue} numberOfLines={1}>
        {value}
      </Text>
      <View style={styles.specCaptionRow}>
        <Text style={styles.specCaption} numberOfLines={1}>
          {caption}
        </Text>
        <ChevronDownIcon size={11} color="#8A97A5" />
      </View>
    </TouchableOpacity>
  );
}

// Horizontal choice chips — a one-line option group for sheets. Radio
// semantics: exactly one selected.
function ChipGroup({options, selected, onSelect}) {
  return (
    <View style={styles.chipGroup} accessibilityRole="radiogroup">
      {options.map(o => {
        const on = o.value === selected;
        return (
          <TouchableOpacity
            key={String(o.value)}
            onPress={() => onSelect(o.value)}
            activeOpacity={0.85}
            accessibilityRole="radio"
            accessibilityState={{selected: on}}
            accessibilityLabel={o.label}
            style={[styles.choiceChip, on && styles.choiceChipOn]}>
            <Text style={[styles.choiceChipText, on && styles.choiceChipTextOn]}>
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// A two-way segmented switch for the details sheet's modes.
function SegmentBtn({label, on, onPress}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="tab"
      accessibilityState={{selected: on}}
      style={[styles.segmentBtn, on && styles.segmentBtnOn]}>
      <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

// One sheet, three contents. A single presenter (@gorhom/bottom-sheet) keeps
// the chrome, backdrop, drag-to-dismiss and keyboard handling in one place.
function ControlSheet({visible, title, onClose, children}) {
  const insets = useSafeAreaInsets();
  const {height: winH} = useWindowDimensions();
  const sheetRef = useRef(null);
  // Only dismiss a sheet that has actually been presented. Calling dismiss()
  // on a never-presented BottomSheetModal pushes its internal status to
  // DISMISSING, after which present() silently no-ops — measured: all four
  // sheets called dismiss() on mount and none could ever open.
  const everPresentedRef = useRef(false);
  useEffect(() => {
    if (visible) {
      everPresentedRef.current = true;
      sheetRef.current?.present();
    } else if (everPresentedRef.current) {
      sheetRef.current?.dismiss();
    }
  }, [visible]);
  const renderBackdrop = useCallback(
    props => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.55}
        pressBehavior="close"
      />
    ),
    [],
  );
  return (
    <BottomSheetModal
      ref={sheetRef}
      onDismiss={onClose}
      enablePanDownToClose
      enableDynamicSizing
      // The sport sheet lists every sport; capping the sheet keeps it from
      // covering the viewfinder entirely on a small phone.
      maxDynamicContentSize={Math.round(winH * 0.7)}
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.sheetBg}
      handleIndicatorStyle={styles.sheetHandle}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize">
      <BottomSheetScrollView
        bounces={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.sheetContent,
          {paddingBottom: Math.max(insets.bottom, 14)},
        ]}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" hitSlop={10}>
            <Text style={styles.sheetDone}>Done</Text>
          </TouchableOpacity>
        </View>
        {children}
      </BottomSheetScrollView>
    </BottomSheetModal>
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
