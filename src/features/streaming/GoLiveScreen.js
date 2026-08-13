import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  useWindowDimensions,
} from 'react-native';
import {BlurView} from '@react-native-community/blur';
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
import {useOverlayStack, OverlayLibrarySheet, OverlayManager} from './overlays';
import {getCatalogItem} from '../../components/overlays/catalog';
import FrostedPanel from '../../components/ui/FrostedPanel';
// The panes and the app's modals share one blur recipe — see FrostedPanel.
import {PANEL_BLUR_AMOUNT, panelBlurType} from '../../components/ui/FrostedPanel';
import useDeviceOrientation from './useDeviceOrientation';
import {PlatformGlyph} from './platformIcons';
import {SPORTS, getSport, formatControls, formatValue, matchLengthKey, sampleScoreContext} from './scoring';
import {ORIENTATION, ORIENTATION_META, videoDimensions} from './orientation';
import {DEFAULT_OVERLAY_POSITION} from './overlayPosition';
import {switchCamera, setTorch, getCameraCapabilities, isRotationLocked} from './StreamingBridge';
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
  CheckIcon,
  SwitchCameraIcon,
  SlidersIcon,
  SettingsIcon,
  LayersIcon,
  FlashlightIcon,
  SignalIcon,
  MicIcon,
  BatteryIcon,
  ThermometerIcon,
  ChevronRightIcon,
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

// ── The three pages ────────────────────────────────────────────────────────
//
// One screen, three panes side by side, with the LIVE pane in the middle and
// the camera running full-bleed under all of them. The side panes sit on a
// blurred, dimmed version of the same feed rather than an opaque sheet, so the
// shot never goes away while you set the broadcast up — you are still framing
// while you choose graphics.
//
// This is what lets the middle pane stay minimal: everything that used to be a
// modal sheet stacked over the viewfinder (sport, format, quality, recording)
// now lives one swipe away instead.
//
// Order is left to right, so a finger moving RIGHT reveals OVERLAYS and a
// finger moving LEFT reveals SETTINGS. Swap these two numbers to flip that; the
// panes are rendered from this order and nothing else encodes a side.
const PAGE_OVERLAYS = 0;
const PAGE_LIVE = 1;
const PAGE_SETTINGS = 2;
const PAGE_COUNT = 3;

/**
 * A spring-animated counter-rotation for the viewfinder's glyphs.
 *
 * Returns an animated style, so callers put it on an `Animated.View`/`Text`.
 * Interpolating DEGREES rather than swapping a static transform is what makes
 * the turn read as the UI keeping up with the phone instead of a frame-drop:
 * the animation runs on the native driver, so it costs nothing on a screen
 * whose main job is not dropping camera frames.
 *
 * Rotation is expressed as a NUMBER of quarter-turns internally. Interpolating
 * between '90deg' and '-90deg' strings would take the long way round through 0
 * — a half-circle spin for what is a 180° flip between the two landscapes.
 */
function useAnimatedRotation(deg) {
  const turns = deg === '90deg' ? 1 : deg === '-90deg' ? -1 : 0;
  const v = useRef(new Animated.Value(turns)).current;
  useEffect(() => {
    Animated.spring(v, {
      toValue: turns,
      useNativeDriver: true,
      speed: 12,
      bounciness: 6,
    }).start();
  }, [turns, v]);
  return useMemo(
    () => ({
      transform: [
        {
          rotate: v.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: ['-90deg', '0deg', '90deg'],
          }),
        },
      ],
    }),
    [v],
  );
}

// Real backdrop blur behind the side panes is iOS-only, for the same reason as
// the tab bar (see navigation/BlurTabBar.js): the library's Android path
// snapshots the view tree every frame, and here the thing behind it is a live
// camera feed. Android gets the dim alone, which is honest — it costs depth,
// never legibility.
const BLURS = Platform.OS === 'ios';

// How often the cheap device readings refresh while the tab is on screen.
const DEVICE_POLL_MS = 20_000;

// How long the "you turned the phone" notice stays up. Two lines to read, and
// it is confirming something the operator just did rather than asking for a
// decision, so it can go on its own.
const HOLD_NOTICE_MS = 2600;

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

  // Which control sheet is open: 'destination' | 'title' | null. Sport, format
  // and quality used to be sheets too; they are the Settings PANE now.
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

  // Overlays chosen BEFORE going live. A quick start used to hand the live
  // screen a hard-coded empty stack, so the only way to put a graphic on air
  // was to open the manager once already broadcasting. The stack is unstaged
  // (`staged: false`) because nothing is on air yet — there is no Program to
  // protect, so a pick applies immediately.
  const overlayStore = useOverlayStack({initialStack: [], staged: false});
  const [overlayPickerOpen, setOverlayPickerOpen] = useState(false);
  // True while a layer row is being drag-reordered — freezes the pane's own
  // vertical scroll so the drag isn't fighting it (same reason StreamScreen's
  // overlay panel does this).
  const [overlayDragging, setOverlayDragging] = useState(false);
  const pickedOverlays = overlayStore.stack;

  // Sport is still changeable after graphics are picked, and the catalog is
  // sport-tagged (a padel scoreboard cannot score badminton). Drop anything the
  // new sport does not support rather than carrying a board that would render
  // the wrong shape on air; sport-neutral graphics (lower thirds, sponsors)
  // declare no sports and survive.
  const {setStack: setOverlayStack} = overlayStore;
  useEffect(() => {
    const kept = pickedOverlays.filter(o => {
      const item = getCatalogItem(o.catalogId);
      return !item?.sports?.length || item.sports.includes(sport);
    });
    if (kept.length !== pickedOverlays.length) setOverlayStack(kept);
  }, [sport, pickedOverlays, setOverlayStack]);

  const gestures = useCameraGestures({
    minZoom: caps?.minZoom ?? 1,
    maxZoom: Math.min(caps?.maxZoom ?? 5, 10),
    // No onSwipeLeft here: the pager IS the horizontal gesture on this screen,
    // and a second reader of the same drag would fight it. The live screen,
    // which has no pager, still uses the swipe to open its overlay panel.
    onDoubleTap: () => handleFlip(),
  });

  // ── "You turned the phone" notice ────────────────────────────────────────
  //
  // Fires on a portrait↔landscape change of the PHYSICAL hold, and says what
  // that did. It exists because rotating the phone here produces no visible
  // rotation — this screen is a portrait viewfinder by design — and silence
  // after a deliberate physical action reads as a fault.
  //
  // IT DOES NOT BLAME THE ROTATION LOCK, and must not be changed to. The
  // obvious guess is that the UI stayed put because the user's auto-rotate lock
  // is on, and that guess is wrong: the hold comes from the raw accelerometer
  // (UIDevice orientation notifications on iOS, OrientationEventListener on
  // Android — both documented in those files as reporting THROUGH the lock), and
  // the live screen rotates via an app-level supported-orientations override,
  // which the lock does not gate either. A "check your auto-rotate setting"
  // toast would send someone to a switch that changes nothing here and leave the
  // real answer unsaid. So the notice states the real answer instead.
  //
  // Keyed on isLandscape, not on `orientation`: turning the phone from one
  // landscape onto the other is not a change worth announcing.
  const [holdNotice, setHoldNotice] = useState(null);
  const holdAnim = useRef(new Animated.Value(0)).current;
  const heldLandscapeRef = useRef(device.isLandscape);
  const holdTimerRef = useRef(null);

  // The system auto-rotate lock, polled while this tab is focused because it is
  // changed OUTSIDE the app (Control Centre / quick settings) and there is no
  // notification for it. Three states — see StreamingBridge.isRotationLocked:
  // true (Android, locked), false (Android, free), null (iOS, unknowable).
  const [rotationLocked, setRotationLocked] = useState(null);
  useEffect(() => {
    if (!isFocused) return undefined;
    let alive = true;
    const read = () => isRotationLocked().then(v => alive && setRotationLocked(v));
    read();
    const id = setInterval(read, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [isFocused]);

  useEffect(() => {
    if (heldLandscapeRef.current === device.isLandscape) return;
    heldLandscapeRef.current = device.isLandscape;
    const held = device.isLandscape ? ORIENTATION.LANDSCAPE : ORIENTATION.PORTRAIT;

    // The rotation-lock line, worded from what we actually KNOW. Android reads
    // the real flag and can state it; iOS cannot read it at all, so it asks
    // rather than asserts — telling someone their lock is on when it is off is
    // worse than not mentioning it. Either way it is a SECOND line under the
    // format notice, not a replacement: what the turn did to the broadcast is
    // the more useful fact, and the lock does not change it.
    const lockLine =
      rotationLocked === true
        ? 'Auto-rotate is locked in your device settings — that is why the screen did not turn.'
        : rotationLocked === null && device.isLandscape
        ? 'Screen did not turn? Check auto-rotate in your device settings.'
        : null;

    setHoldNotice(
      formatMode === 'auto'
        ? {
            title: `${ORIENTATION_META[held].label} · ${ORIENTATION_META[held].ratio}`,
            body: 'Your broadcast follows how you hold the phone. This screen stays portrait.',
            lock: lockLine,
          }
        : {
            title: `Pinned to ${ORIENTATION_META[formatMode].label} · ${ORIENTATION_META[formatMode].ratio}`,
            body: 'Turning the phone will not change it — set Format on the Settings pane.',
            lock: lockLine,
          },
    );
  }, [device.isLandscape, formatMode, rotationLocked]);

  // Show, hold, fade. Re-triggering while one is up restarts the clock rather
  // than queueing a second — the latest hold is the only one that is true.
  useEffect(() => {
    if (!holdNotice) return undefined;
    clearTimeout(holdTimerRef.current);
    holdAnim.setValue(0);
    Animated.timing(holdAnim, {toValue: 1, duration: 180, useNativeDriver: true}).start();
    holdTimerRef.current = setTimeout(() => {
      Animated.timing(holdAnim, {toValue: 0, duration: 260, useNativeDriver: true}).start(
        ({finished}) => finished && setHoldNotice(null),
      );
    }, HOLD_NOTICE_MS);
    return () => clearTimeout(holdTimerRef.current);
  }, [holdNotice, holdAnim]);

  // ── Pager ────────────────────────────────────────────────────────────────
  const pagerRef = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [page, setPage] = useState(PAGE_LIVE);
  const centredRef = useRef(false);
  const pageW = root.width;

  // Open on the LIVE pane. Done imperatively after the first real measurement
  // rather than through `contentOffset`, which needs a width we do not have on
  // the first render and behaves differently across the two platforms.
  useEffect(() => {
    if (!pageW) return;
    // First real measurement opens on LIVE; any LATER change of width (a split
    // view, an iPad resize) re-aligns to whichever page is currently showing,
    // because a paged offset computed against the old width lands between pages.
    const target = centredRef.current ? page : PAGE_LIVE;
    centredRef.current = true;
    // Next frame: the ScrollView has to have laid its content out first, or the
    // offset is applied against a zero-width canvas and silently lands at 0.
    const id = requestAnimationFrame(() => {
      pagerRef.current?.scrollTo({x: target * pageW, animated: false});
      scrollX.setValue(target * pageW);
    });
    return () => cancelAnimationFrame(id);
    // `page` deliberately absent: this re-aligns on WIDTH changes, and reacting
    // to page here would fight goToPage's own animated scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageW, scrollX]);

  const goToPage = useCallback(
    i => {
      if (!pageW) return;
      setPage(i);
      pagerRef.current?.scrollTo({x: i * pageW, animated: true});
    },
    [pageW],
  );

  // The side panes ride on a blurred, dimmed copy of the live feed. Opacity is
  // driven straight off the scroll offset on the native thread, so the blur
  // arrives WITH the finger rather than after it — that continuity is most of
  // what makes the swipe feel like moving one surface rather than opening a
  // modal.
  const sideOpacity = useMemo(
    () =>
      pageW
        ? scrollX.interpolate({
            inputRange: [0, pageW, pageW * 2],
            outputRange: [1, 0, 1],
            extrapolate: 'clamp',
          })
        : 0,
    [pageW, scrollX],
  );

  // Scoring/game format for the stream being started. Empty until touched, so
  // an untouched quick start still takes the sport's own defaults; the keys are
  // the ones the sport's engine reads (scoring/index.js#formatControls).
  const [scoring, setScoring] = useState({});
  const gameControls = useMemo(() => formatControls(sport), [sport]);
  const lengthKey = matchLengthKey(sport);
  const lengthValue = scoring[lengthKey] ?? formatValue(sport, scoring, lengthKey) ?? 2;
  const patchScoring = useCallback(p => setScoring(prev => ({...prev, ...p})), []);

  // Sample score for the overlay pane's layer previews. Nothing is being scored
  // yet, so the boards render the sport's own placeholder frame — the same
  // helper the Streams list and the stream hub use, which is what keeps a
  // preview's score boxes honest to the sport (scoring/index.js#scoreCells).
  const overlayPreviewContext = useMemo(
    () => ({sport, ...sampleScoreContext(sport), teamA: 'TEAM A', teamB: 'TEAM B'}),
    [sport],
  );
  // Sport changes what the controls MEAN (a padel point mode is meaningless for
  // badminton), so start the next sport from its own defaults rather than
  // carrying keys the new engine never reads.
  useEffect(() => {
    // No-op when already empty, so this does not cost a render on mount.
    setScoring(prev => (Object.keys(prev).length ? {} : prev));
  }, [sport]);
  const lensStops = useMemo(() => deriveLensStops(caps), [caps]);

  // ── The whole orientation story on this screen ───────────────────────────
  //
  // THE LAYOUT DOES NOT ROTATE. Turning the phone spins the icon-only controls
  // to stay upright in the operator's hands and changes nothing else — exactly
  // what the iOS Camera app, Prism and every other viewfinder do.
  //
  // A version that reflowed the whole screen was built and removed: rotating a
  // viewfinder moves the shutter out from under the thumb that was already on
  // it, re-lays the preview mid-composition, and turns a stable frame into a
  // moving one at the moment the operator is trying to hold it still. The
  // controls a sideways hand needs are the small round ones, and those are
  // legible at any angle once the glyph inside them is upright.
  //
  // TEXT AND THE PRIMARY BUTTON STAY PUT. A word rotated 90° is unreadable in
  // the time anyone gives it, and a 190pt READY pill on its side is a target
  // that has moved for no gain. Only glyphs turn.
  const glyphRotation =
    device.orientation === 'landscape-right'
      ? '90deg'
      : device.orientation === 'landscape-left'
      ? '-90deg'
      : '0deg';
  // Spring rather than snap: the phone turns over a beat, and a glyph that
  // jumps 90° reads as a glitch while one that swings reads as the UI keeping
  // up. Native-driven, so it costs nothing on the preview.
  const glyphRot = useAnimatedRotation(glyphRotation);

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
  // The destination in ITS SHORTEST HONEST FORM, for prose: "stream to YouTube"
  // reads, "stream to YouTube · Public" does not. destCaption below is the
  // fuller line the card shows, privacy and schedule included.
  const destName = configured
    ? destination.account?.name
      ? `${destination.platform.label} (${destination.account.name})`
      : destination.platform.label
    : 'your destination';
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

  // ── The pre-flight summary, split into its own fields ────────────────────
  // `destCaption` above is one line for places that only have room for one (the
  // Settings pane row, accessibility labels). The armed card has room to
  // separate WHERE from WHO, so it does: the platform is the headline and the
  // account, privacy or schedule is the detail under it. Reading "YouTube" and
  // "Ahmed Faiyaz · Public" as two facts is the difference between checking a
  // destination and skimming a string.
  const platformLabel = configured ? destination.platform.label : 'No destination';
  const destDetail = checking
    ? 'Checking destinations…'
    : !configured
    ? 'Tap to connect one'
    : isYouTube && ytSelectedBroadcast
    ? `${ytSelectedBroadcast.title || 'Scheduled broadcast'} · Scheduled`
    : [destination.account?.name, isYouTube ? privacyLabel : null]
        .filter(Boolean)
        .join(' · ') || 'Connected';

  // The facts worth checking before the second tap, each opening the thing that
  // owns it. Ordered by what it COSTS to get wrong: the encode goes out as it
  // is set, the graphics are burned in and cannot be taken back, the match
  // format decides how the scoreboard behaves for the next hour. Recording is
  // last and only when on — it is an exception, not a setting.
  const preflightFacts = useMemo(() => {
    const facts = [
      {key: 'quality', label: `${resLabel} · ${fps}fps`, to: PAGE_SETTINGS},
      {key: 'format', label: ORIENTATION_META[orientation].ratio, to: PAGE_SETTINGS},
      {
        key: 'match',
        label: `${SPORTS[sport]?.label} · Best of ${lengthValue * 2 - 1}`,
        to: PAGE_SETTINGS,
      },
      {
        key: 'overlays',
        label: pickedOverlays.length
          ? `${pickedOverlays.length} overlay${pickedOverlays.length === 1 ? '' : 's'}`
          : 'No overlays',
        // Stated even at zero: "I meant to add the scoreboard" is a thing you
        // want to notice BEFORE the broadcast, not from the archive afterwards.
        muted: pickedOverlays.length === 0,
        to: PAGE_OVERLAYS,
      },
    ];
    if (recordLocally) facts.push({key: 'rec', label: 'Saving a copy', to: PAGE_SETTINGS});
    return facts;
  }, [resLabel, fps, orientation, sport, lengthValue, pickedOverlays.length, recordLocally]);

  // NOTE: this screen used to draw a BROADCAST FRAME GUIDE — corner ticks, a
  // thirds grid and a "16:9 · 1080p" tag marking the exact region of the sensor
  // that would be encoded. Removed by request. It was honest about the crop (a
  // phone screen is ~19.5:9, so a 16:9 stream loses top and bottom and a 9:16
  // one loses the sides), but it put a permanent box of chrome over the shot,
  // and the format it described is now one swipe away on the Settings pane. Its
  // geometry hung off the measured root height and the control panel's height,
  // which is why `panelH` went with it.
  //
  // ── Actions ─────────────────────────────────────────────────────────────
  // A dark veil pulsed over the preview while the camera swaps.
  //
  // This is not decoration. Switching capture devices tears the session down and
  // brings another up, and for those few frames the preview shows whatever it
  // has — a freeze, a stretch, a flash of the wrong aspect. Covering it turns a
  // glitch into a transition. In and out on different curves: fast to hide (the
  // glitch is already starting), slower to reveal (the new feed should arrive,
  // not appear).
  const flipVeil = useRef(new Animated.Value(0)).current;
  const handleFlip = useCallback(async () => {
    Animated.sequence([
      Animated.timing(flipVeil, {toValue: 1, duration: 90, useNativeDriver: true}),
      Animated.delay(70),
      Animated.timing(flipVeil, {toValue: 0, duration: 260, useNativeDriver: true}),
    ]).start();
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
  }, [gestures, flipVeil]);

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
      // A stack, never null: stack-mode is what gives the live screen its
      // overlay manager (add/remove/reorder, the Add-Overlay library,
      // Program/Preview + TAKE) — null selects the legacy single-scoreboard
      // path, which resolves a default board and burns it in unasked.
      // Whatever the operator picked here (swipe left on the viewfinder) goes
      // on air from the first frame; an untouched quick start still begins as
      // a clean camera feed, because the stack starts empty.
      overlays: pickedOverlays,
      // The game format set on the Settings pane. Null when untouched, which is
      // what tells scoringOverrides to fall back to the sport's own defaults.
      scoringConfig: Object.keys(scoring).length ? scoring : null,
      // Tell the live screen to run its own go-live ceremony (orientation
      // notice, then 3-2-1) the moment the camera is up, instead of waiting
      // for a second press of a button the user already pressed here.
      autoStart: true,
    }),
    [dims, targetBitrate, fps, adaptive, recordLocally, shownTitle, sport, destination, prefs, pickedOverlays, scoring],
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
        // Same contract as the quick GO LIVE path: a stack, never null. null
        // selects the legacy single-scoreboard path, which resolves a default
        // board and burns it in unasked. Carrying the picks means stepping up
        // to the full form does not quietly discard them.
        overlays: pickedOverlays,
        scoringConfig: Object.keys(scoring).length ? scoring : undefined,
      },
    });
  }, [navigation, sport, dims, targetBitrate, fps, adaptive, destination, pickedOverlays, scoring]);

  // ── The primary action: ARM, then COMMIT ─────────────────────────────────
  // `armed` is the review state: the broadcast card is showing and the button
  // has become a red GO LIVE with a Cancel under it.
  //
  // NO auto-timeout. An earlier pass stood the button down after a few seconds,
  // on the theory that a hot go-live button under the thumb is an accident
  // waiting to happen. That reasoning stopped applying once arming started
  // revealing a card the operator is meant to READ — a control that vanishes
  // mid-sentence is a worse failure than the one it was guarding against, and
  // the risk is already covered: the trigger is now a distinct red button with
  // a different word on it, and Cancel sits directly beneath.
  const [armed, setArmed] = useState(false);
  const disarm = useCallback(() => setArmed(false), []);

  // ── Arming, as a transition rather than a swap ───────────────────────────
  // The card and the Cancel are conditionally rendered, so they need a mounted
  // flag to animate OUT — React would otherwise unmount them the instant the
  // state flips and there would be nothing left to fade. `armVisible` outlives
  // `armed` by exactly the length of the exit.
  //
  // Rise on entry, no fall on exit: the card slides up into place because it is
  // arriving from the button that summoned it, and drops straight out because a
  // dismissal should not linger. Entry is also the slower of the two — you read
  // what arrives, you do not read what leaves.
  const armAnim = useRef(new Animated.Value(0)).current;
  const [armVisible, setArmVisible] = useState(false);
  const showBroadcastCard = armed || !configured;
  useEffect(() => {
    if (showBroadcastCard) setArmVisible(true);
    Animated.timing(armAnim, {
      toValue: showBroadcastCard ? 1 : 0,
      duration: showBroadcastCard ? 220 : 140,
      useNativeDriver: true,
    }).start(({finished}) => {
      if (finished && !showBroadcastCard) setArmVisible(false);
    });
  }, [showBroadcastCard, armAnim]);
  // Memoised: `interpolate` builds a new animated NODE on every call, and this
  // style is handed to two different views on every render of a screen that
  // re-renders on each device-status poll.
  const armStyle = useMemo(
    () => ({
      opacity: armAnim,
      transform: [
        {translateY: armAnim.interpolate({inputRange: [0, 1], outputRange: [12, 0]})},
      ],
    }),
    [armAnim],
  );

  // The primary springs when it changes state. Not a flourish: READY → GO LIVE
  // changes the word AND the fill, and a step change of both at once reads as a
  // different button appearing. The spring says it is the same button, moved.
  const primaryPop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    primaryPop.setValue(0.94);
    Animated.spring(primaryPop, {
      toValue: 1,
      useNativeDriver: true,
      speed: 14,
      bounciness: 9,
    }).start();
  }, [armed, primaryPop]);

  // Press feedback, as a squash rather than a dim. This button is white at rest
  // and red when armed; an opacity fade means something different on each, and
  // on the white one it barely registers. Scale reads the same on both. Kept as
  // its own value and composed as a SECOND scale in the transform, so a press
  // during the state-change spring does not cancel it.
  const primaryPress = useRef(new Animated.Value(1)).current;
  const pressPrimary = useCallback(
    down =>
      Animated.spring(primaryPress, {
        toValue: down ? 0.95 : 1,
        useNativeDriver: true,
        speed: 22,
        bounciness: 6,
      }).start(),
    [primaryPress],
  );
  // ANY change to what is about to go out cancels the arm, along with leaving
  // the live pane. The confirmation was for the broadcast as it stood when the
  // button was pressed; if the destination or the encode has moved since, it is
  // no longer a confirmation of anything. Depends on the destination's IDENTITY
  // rather than the object, which is re-fetched on every focus and would
  // otherwise disarm on its own.
  const destKey = `${destination?.platform?.id ?? ''}:${destination?.account?.name ?? ''}`;
  useEffect(() => {
    setArmed(false);
  }, [page, sport, destKey, formatMode, resLabel, fps, bitrate, adaptive, recordLocally]);

  const handlePrimary = useCallback(() => {
    if (!configured) {
      navigation.navigate('StreamDestinations');
      return;
    }
    if (!armed) {
      impactMedium();
      setArmed(true);
      return;
    }
    setArmed(false);
    handleGoLive();
  }, [configured, armed, navigation, handleGoLive]);

  // READY at rest, GO LIVE once armed. Both the WORD and the COLOUR change,
  // which is belt and braces on purpose: this is the one control on the screen
  // whose second press is not undoable.
  const ctaLabel = preparing
    ? 'PREPARING…'
    : !configured
    ? 'CONNECT'
    : armed
    ? 'GO LIVE'
    : 'READY';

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

      {/* Over the picture, under every control: a flip should hide the feed,
          not the buttons. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.flipVeil, {opacity: flipVeil}]}
      />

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

      {/* Blurred, dimmed copy of the feed that the SIDE panes ride on. One
          layer for both of them, faded by scroll position, so the transition is
          continuous in either direction and there is nothing to mount or
          unmount mid-swipe. Never interactive — the panes above it own touch. */}
      <Animated.View
        style={[StyleSheet.absoluteFill, {opacity: sideOpacity}]}
        pointerEvents="none">
        {BLURS ? (
          <BlurView
            style={StyleSheet.absoluteFill}
            blurType={panelBlurType(true)}
            blurAmount={PANEL_BLUR_AMOUNT}
            reducedTransparencyFallbackColor="#0B0E13"
          />
        ) : null}
        <View style={styles.paneScrim} />
      </Animated.View>

      {/* The pager. Absolute so it layers over the IN-FLOW camera without
          taking flow space away from it (see `camera` in the styles — that one
          is load-bearing). Rendered only once the width is known, because a
          paged ScrollView with zero-width pages snaps to nothing. */}
      {pageW > 0 ? (
        <Animated.ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          // Fast deceleration is what stops a flick drifting past the snap and
          // settling back — the difference between "pages" and "a scroll view".
          decelerationRate="fast"
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          // A layer being drag-reordered on the overlays pane must not also
          // page the whole screen sideways.
          scrollEnabled={!overlayDragging}
          style={StyleSheet.absoluteFill}
          scrollEventThrottle={16}
          onScroll={Animated.event([{nativeEvent: {contentOffset: {x: scrollX}}}], {
            useNativeDriver: true,
          })}
          onMomentumScrollEnd={e =>
            setPage(Math.round(e.nativeEvent.contentOffset.x / pageW))
          }>
          {/* ── LEFT: overlays, over the live feed ── */}
          <View style={[styles.pane, {width: pageW}]}>
            <View style={[styles.paneBody, {paddingTop: insets.top + 10, paddingBottom: TAB_BAR_SPACE + insets.bottom + 10}]}>
              <Text style={styles.paneTitle}>Overlays</Text>
              <Text style={styles.paneSub}>
                Graphics burned into the broadcast. Everything here goes out from
                the first frame.
              </Text>
              <ScrollView
                style={styles.paneScroll}
                contentContainerStyle={styles.paneScrollContent}
                showsVerticalScrollIndicator={false}
                scrollEnabled={!overlayDragging}>
                <OverlayManager
                  overlay={overlayStore}
                  sport={sport}
                  onAddPress={() => setOverlayPickerOpen(true)}
                  previewContext={overlayPreviewContext}
                  previewWidth={Math.min(pageW - 56, 320)}
                  previewOrientation={orientation}
                  onDragActiveChange={setOverlayDragging}
                />
              </ScrollView>
            </View>
          </View>

          {/* ── MIDDLE: the viewfinder and GO LIVE ── */}
          <View style={[styles.pane, {width: pageW}]}>
            {/* Gesture surface: tap to focus, pinch to zoom. It lives INSIDE
                this pane so the pager owns horizontal drags and the two never
                argue; the pane is screen-sized, so the coordinates it measures
                still map onto the full-bleed preview underneath. */}
            <View
              style={styles.gestureLayer}
              onLayout={gestures.onLayout}
              {...gestures.panHandlers}>
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={gestures.focusAtEvent}
                accessibilityLabel="Tap to focus"
              />
            </View>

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

            {/* Rotation notice. Over the shot, clear of the dots and the rail —
                it is a confirmation, so it sits where the eye already is rather
                than at the edge of the screen. Never interactive: it answers a
                question and leaves. */}
            {holdNotice ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.holdNotice,
                  {
                    opacity: holdAnim,
                    transform: [
                      {
                        translateY: holdAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [8, 0],
                        }),
                      },
                    ],
                  },
                ]}>
                <Text style={styles.holdNoticeTitle}>{holdNotice.title}</Text>
                <Text style={styles.holdNoticeBody}>{holdNotice.body}</Text>
                {holdNotice.lock ? (
                  <Text style={styles.holdNoticeLock}>{holdNotice.lock}</Text>
                ) : null}
              </Animated.View>
            ) : null}

            {/* Advanced setup — the escape hatch to the full form (teams, simulcast,
                hand-tuned encode). A quiet corner control: everything the common
                path needs lives in the broadcast card below. */}
            <TouchableOpacity
              onPress={handleAdvanced}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Advanced setup"
              style={[styles.topBtn, {top: insets.top + 8}]}>
              <Animated.View style={glyphRot}>
                <SlidersIcon size={18} color="#F5F8FB" />
              </Animated.View>
            </TouchableOpacity>

            {/* Camera rail — flip, torch and the real lens set, thumb-reachable
                on the right edge. CAMERA controls only: the overlays button used
                to live at its head, and moving it into the action row put it
                beside the thing it affects (what goes out) instead of beside the
                things that change the shot. Anchored to the safe area; it clears
                the Advanced button and the page dots opposite it. */}
            <View style={[styles.rail, {top: insets.top + 56}]}>
              <TouchableOpacity
                onPress={handleFlip}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Switch camera"
                style={styles.railBtn}>
                <Animated.View style={glyphRot}>
                  <SwitchCameraIcon size={18} color="#F5F8FB" />
                </Animated.View>
              </TouchableOpacity>

              {caps?.hasTorch ? (
                <TouchableOpacity
                  onPress={handleTorch}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{selected: torchOn}}
                  accessibilityLabel={torchOn ? 'Turn off torch' : 'Turn on torch'}
                  style={[styles.railBtn, torchOn && styles.railBtnOn]}>
                  <Animated.View style={glyphRot}>
                    <FlashlightIcon size={17} color={torchOn ? '#FFFFFF' : '#F5F8FB'} />
                  </Animated.View>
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
                        <Animated.Text style={[styles.railText, on && styles.railTextOn, glyphRot]}>
                          {formatLens(f)}
                        </Animated.Text>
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
                <Animated.Text style={[styles.railText, proOpen && styles.railTextOn, glyphRot]}>
                  PRO
                </Animated.Text>
              </TouchableOpacity>
            </View>

            {/* ── Bottom controls ──
                A FROSTED panel, not the flat near-black slab it was. That slab
                cut the shot off at a hard horizontal line and made the bottom
                third of the screen stop being a viewfinder; blurring it keeps
                the picture running under the controls, which is the whole point
                of putting them over the camera instead of beside it. Same
                material as the side panes and the app's sheets — see
                ui/FrostedPanel.js. */}
            <FrostedPanel
              tone="dark"
              style={[
                styles.bottom,
                // The tab bar FLOATS (absolutely positioned pill), so unlike the old
                // docked bar it reserves no layout space — `bottom: 0` now means the
                // true screen edge, and the pill would sit on top of the GO LIVE
                // button. Reserve its footprint here instead.
                {paddingBottom: TAB_BAR_SPACE + Math.max(insets.bottom, 10)},
              ]}>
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

              {/* The broadcast card — WHO and WHERE, shown only once the button
                  is armed (or when there is no destination yet and it has to
                  say so). Prism does the same, and it is the right call: at rest
                  the middle pane is a viewfinder and a button, and the card
                  appears exactly at the moment it becomes the thing you must
                  check — "am I about to publish this, there?". The Settings
                  pane's Broadcast group states the same facts for anyone who
                  wants them without arming. */}
              {armVisible ? (
                <Animated.View style={[styles.card, armStyle]}>
                  {/* WHERE — the headline fact, and the one that costs the most
                      to get wrong. Platform on its own line, account and privacy
                      under it. Tapping opens the destination sheet. */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setSheet('destination')}
                    accessibilityRole="button"
                    accessibilityLabel={`Destination: ${destCaption}. Change`}
                    style={styles.cardHeader}>
                    <View style={[styles.destTile, !configured && !checking && styles.destTileWarn]}>
                      {checking ? (
                        <ActivityIndicator size="small" color="#8A97A5" />
                      ) : configured ? (
                        <PlatformGlyph id={destination.platform.id} size={22} />
                      ) : (
                        <GlobeIcon size={18} color="#F59E0B" />
                      )}
                    </View>
                    <View style={styles.cardHeaderText}>
                      <Text
                        style={[
                          styles.cardTitle,
                          !configured && !checking && styles.cardCaptionWarn,
                        ]}
                        numberOfLines={1}>
                        {platformLabel}
                      </Text>
                      <Text
                        style={[
                          styles.cardCaption,
                          !configured && !checking && styles.cardCaptionWarn,
                        ]}
                        numberOfLines={1}>
                        {destDetail}
                      </Text>
                    </View>
                    <ChevronRightIcon size={18} color="#8A97A5" />
                  </TouchableOpacity>

                  <View style={styles.cardDivider} />

                  {/* WHAT it will be called. */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={openTitleSheet}
                    accessibilityRole="button"
                    accessibilityLabel={`Broadcast title: ${shownTitle}. Edit`}
                    style={styles.cardTitleRow}>
                    <Text style={styles.cardBroadcastTitle} numberOfLines={1}>
                      {shownTitle}
                    </Text>
                    <EditIcon size={15} color="#8A97A5" />
                  </TouchableOpacity>

                  <View style={styles.cardDivider} />

                  {/* HOW — the rest of the pre-flight, each fact a chip that
                      opens the pane that owns it. Chips rather than a paragraph
                      because these are scanned, not read: the operator is
                      checking that nothing has drifted since last time, and a
                      wrong one has to be findable in a glance. */}
                  <View style={styles.factRow}>
                    {preflightFacts.map(f => (
                      <TouchableOpacity
                        key={f.key}
                        activeOpacity={0.75}
                        onPress={() => goToPage(f.to)}
                        accessibilityRole="button"
                        accessibilityLabel={`${f.label}. Change`}
                        style={styles.fact}>
                        <Text
                          style={[styles.factText, f.muted && styles.factTextMuted]}
                          numberOfLines={1}>
                          {f.label}
                        </Text>
                        <ChevronRightIcon size={11} color="#61707F" />
                      </TouchableOpacity>
                    ))}
                  </View>
                </Animated.View>
              ) : null}

              {/* ── The action row ──────────────────────────────────────────
                  A small centred primary flanked by the two side panes, instead
                  of one full-width bar. Three things follow from that shape:

                  · the button stops dominating a screen whose subject is the
                    shot behind it, and the eye lands on the picture first;
                  · the panes get a VISIBLE way in. They were reachable only by
                    swiping or by tapping a 6pt page dot, which is a gesture and
                    a hairline — neither is an affordance;
                  · the two icons balance the button, so a centred control does
                    not read as an orphan floating in the middle of the bar. */}
              <View style={styles.actionRow}>
                <RoundAction
                  icon={<LayersIcon size={20} color="#F5F8FB" />}
                  label="Overlays"
                  badge={pickedOverlays.length}
                  glyphRot={glyphRot}
                  onPress={() => goToPage(PAGE_OVERLAYS)}
                />

                {/* ARM, THEN COMMIT — the Prism Live pattern. Going live is not
                    undoable (it publishes to a real audience the moment it
                    connects) and this button sits under the thumb on a screen
                    you are also using to frame a shot.

                    At rest it is WHITE and says READY: a neutral, quiet state
                    that claims nothing. The first tap reveals the broadcast card
                    above — who and where — and turns the button RED with GO
                    LIVE on it. Red is this app's "you are live" colour, so the
                    button only wears it while it genuinely is the trigger.

                    No glyph. The word is the whole message at this size, and a
                    dot beside it competes with the LIVE indicator the broadcast
                    itself will raise. */}
                <Animated.View
                  style={{transform: [{scale: primaryPop}, {scale: primaryPress}]}}>
                  <TouchableOpacity
                    activeOpacity={1}
                    onPress={handlePrimary}
                    onPressIn={() => pressPrimary(true)}
                    onPressOut={() => pressPrimary(false)}
                    disabled={preparing}
                    accessibilityRole="button"
                    accessibilityLabel={
                      !configured
                        ? 'Connect a destination'
                        : armed
                        ? `Go live on ${destName}`
                        : 'Ready. Tap to review and go live'
                    }
                    accessibilityState={{disabled: preparing, busy: preparing}}
                    style={[
                      styles.primary,
                      !configured
                        ? styles.primarySetup
                        : armed
                        ? styles.primaryArmed
                        : styles.primaryIdle,
                      preparing && styles.primaryBusy,
                    ]}>
                    {preparing ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                    <Text
                      style={[
                        styles.primaryText,
                        armed && !preparing && styles.primaryTextOnDark,
                      ]}>
                      {ctaLabel}
                    </Text>
                  </TouchableOpacity>
                </Animated.View>

                {/* SettingsIcon, not SlidersIcon: the Advanced button in the
                    top corner already owns the sliders glyph, and two different
                    destinations behind one icon is a lie in the UI. */}
                <RoundAction
                  icon={<SettingsIcon size={20} color="#F5F8FB" />}
                  label="Settings"
                  glyphRot={glyphRot}
                  onPress={() => goToPage(PAGE_SETTINGS)}
                />
              </View>

              {/* The way out, centred under the button and nowhere else. A hot
                  go-live button with no visible exit is how an accidental
                  broadcast happens, and burying the exit in a corner is the same
                  thing with extra steps. */}
              {armed && !preparing ? (
                <Animated.View style={armStyle}>
                  <TouchableOpacity
                    onPress={disarm}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel"
                    style={styles.armCancelTap}>
                    <Text style={styles.armCancel}>Cancel</Text>
                  </TouchableOpacity>
                </Animated.View>
              ) : null}
            </FrostedPanel>
          </View>

          {/* ── RIGHT: everything about the broadcast that is not the shot ──
              These were four modal sheets stacked over the viewfinder. As a
              pane they are one scroll, the camera stays visible behind them,
              and the middle pane gets to be just the shot and the button. */}
          <View style={[styles.pane, {width: pageW}]}>
            <View style={[styles.paneBody, {paddingTop: insets.top + 10, paddingBottom: TAB_BAR_SPACE + insets.bottom + 10}]}>
              <Text style={styles.paneTitle}>Settings</Text>
              {/* Scope, not a slogan. "Saved for next time" used to sit here and
                  was only half true: the picture and encoding choices persist
                  (viewfinderPrefs), the match format is per-broadcast. */}
              <Text style={styles.paneSub}>Everything about the broadcast except the shot.</Text>
              <ScrollView
                style={styles.paneScroll}
                contentContainerStyle={styles.paneScrollContent}
                showsVerticalScrollIndicator={false}>
                {/* GROUPED, not one long scroll. This pane opened as ten chip
                    rows stacked with nothing between them, which gave the sport
                    and the bitrate the same weight and meant finding either one
                    took reading all ten. Four groups — what is being played,
                    what the picture looks like, how it is compressed, and where
                    it goes — let the eye skip three quarters of the page. */}
                <SettingsGroup caption="Match">
                  <Field label="Sport">
                    <ChipGroup
                      options={sports.map(sp => ({value: sp.id, label: sp.label}))}
                      selected={sport}
                      onSelect={pickSport}
                    />
                  </Field>
                  {/* Game format, straight off the sport registry rather than a
                      hardcoded picker — every control names a key the sport's
                      own engine already reads (scoring/index.js#formatControls),
                      so a sport with no such control simply renders none. */}
                  {gameControls.map(c => (
                    <Field key={c.key} label={c.label}>
                      <ChipGroup
                        options={c.options}
                        selected={scoring[c.key] ?? formatValue(sport, scoring, c.key)}
                        onSelect={v => patchScoring({[c.key]: v})}
                      />
                    </Field>
                  ))}
                  <Field label="Match length">
                    <ChipGroup
                      options={[1, 2, 3, 4].map(n => ({value: n, label: `Best of ${n * 2 - 1}`}))}
                      selected={lengthValue}
                      onSelect={v => patchScoring({[lengthKey]: v})}
                    />
                  </Field>
                </SettingsGroup>

                <SettingsGroup caption="Picture">
                  <Field
                    label="Orientation"
                    note={
                      formatMode === 'auto'
                        ? `Matches how you're holding the phone — right now that's ` +
                          `${ORIENTATION_META[orientation].label.toLowerCase()} ` +
                          `${ORIENTATION_META[orientation].ratio}. Works even with the ` +
                          `system rotation lock on.`
                        : orientation === ORIENTATION.LANDSCAPE
                        ? "Hold the phone sideways when you go live — the broadcast " +
                          "rotates, this screen doesn't."
                        : ORIENTATION_META[ORIENTATION.PORTRAIT].blurb
                    }>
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
                  </Field>
                  <Field label="Resolution">
                    <ChipGroup
                      options={RESOLUTION_OPTIONS.map(r => ({value: r.label, label: r.label}))}
                      selected={resLabel}
                      onSelect={pickResolution}
                    />
                  </Field>
                  <Field label="Frame rate">
                    <ChipGroup
                      options={FPS_OPTIONS.map(f => ({value: f.value, label: f.label}))}
                      selected={fps}
                      onSelect={pickFps}
                    />
                  </Field>
                </SettingsGroup>

                <SettingsGroup caption="Encoding">
                  <Field label="Bitrate">
                    <ChipGroup
                      options={BITRATE_OPTIONS.map(b => ({value: b.value, label: b.label}))}
                      selected={bitrate}
                      onSelect={pickBitrate}
                    />
                  </Field>
                  <Field
                    label="Rate control"
                    note={QUALITY_OPTIONS.find(q => q.value === adaptive)?.sublabel}>
                    <ChipGroup
                      options={QUALITY_OPTIONS.map(q => ({value: q.value, label: q.label}))}
                      selected={adaptive}
                      onSelect={pickAdaptive}
                    />
                  </Field>
                  {/* A real switch, not a row with a tick. On/off is the one
                      control here that is genuinely binary, and a tick reads as
                      "chosen from a list" — which is what every other row in
                      this pane actually is. */}
                  <SettingsRow
                    label="Save video after streaming"
                    sub="Keeps a local copy in your photo library"
                    onPress={() => pickRecordLocally(!recordLocally)}
                    trailing={
                      <Switch
                        value={recordLocally}
                        onValueChange={pickRecordLocally}
                        trackColor={{false: 'rgba(255,255,255,0.16)', true: '#1C7ED6'}}
                        thumbColor="#FFFFFF"
                        ios_backgroundColor="rgba(255,255,255,0.16)"
                      />
                    }
                  />
                </SettingsGroup>

                {/* These two stay as SHEETS behind a row: the destination sheet
                    reaches the network (YouTube schedules) and the details sheet
                    holds a keyboard, and neither belongs inside a horizontal
                    pager. The row states the current value so the pane still
                    answers "where is this going?" without opening anything. */}
                <SettingsGroup caption="Broadcast">
                  <SettingsRow
                    label="Destination"
                    sub={destCaption}
                    warn={!configured && !checking}
                    onPress={() => setSheet('destination')}
                    trailing={<ChevronRightIcon size={18} color="#8A97A5" />}
                  />
                  <SettingsRow
                    label="Title & details"
                    sub={shownTitle}
                    onPress={openTitleSheet}
                    trailing={<ChevronRightIcon size={18} color="#8A97A5" />}
                  />
                </SettingsGroup>
              </ScrollView>
            </View>
          </View>
        </Animated.ScrollView>
      ) : null}

      {/* Page dots. The only thing on screen that says the side panes exist, so
          they sit above the shot rather than tucked under the controls, and each
          is a target in its own right — a swipe is a shortcut, never the only
          way through. */}
      {pageW > 0 ? (
        <View style={[styles.dots, {top: insets.top + 14}]} pointerEvents="box-none">
          {Array.from({length: PAGE_COUNT}, (_, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => goToPage(i)}
              hitSlop={{top: 10, bottom: 10, left: 6, right: 6}}
              accessibilityRole="button"
              accessibilityState={{selected: page === i}}
              accessibilityLabel={
                i === PAGE_OVERLAYS
                  ? 'Overlays'
                  : i === PAGE_SETTINGS
                  ? 'Settings'
                  : 'Go live'
              }>
              {/* scaleX, not an animated `width`: `scrollX` is driven by the
                  native animated module (that is what keeps the dots in step
                  with the finger), and width is not a prop it can animate —
                  interpolating into it throws at runtime. The slot stays 18pt
                  wide either way, so the gaps stay even. */}
              <Animated.View
                style={[
                  styles.dot,
                  {
                    opacity: scrollX.interpolate({
                      inputRange: [(i - 1) * pageW, i * pageW, (i + 1) * pageW],
                      outputRange: [0.32, 1, 0.32],
                      extrapolate: 'clamp',
                    }),
                    transform: [
                      {
                        scaleX: scrollX.interpolate({
                          inputRange: [(i - 1) * pageW, i * pageW, (i + 1) * pageW],
                          outputRange: [0.34, 1, 0.34],
                          extrapolate: 'clamp',
                        }),
                      },
                    ],
                  },
                ]}
              />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}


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
              glyph={<PlatformGlyph id={d.platform.id} size={18} />}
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

      {/* Overlay picker — opened by the Layers rail button or by swiping left
          across the viewfinder. Stays open after each pick so several graphics
          can be chosen in one go; the operator dismisses it with Done. */}
      <OverlayLibrarySheet
        visible={overlayPickerOpen}
        onClose={() => setOverlayPickerOpen(false)}
        sport={sport}
        addedIds={pickedOverlays.map(o => o.catalogId)}
        onAdd={id => overlayStore.addOverlay(id)}
        onRemove={id => overlayStore.removeByCatalogId(id)}
      />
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

/**
 * A round icon action flanking the primary button. Sized to the camera rail's
 * buttons rather than to the primary, so the row reads as one big control with
 * two small ones — not as three peers, which is what a matched set would say.
 */
function RoundAction({icon, label, badge, glyphRot, onPress}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} selected` : label}
      style={styles.roundAction}>
      {/* The glyph turns with the phone; the badge does NOT — it is a number,
          and a number on its side is unreadable. */}
      <Animated.View style={glyphRot}>{icon}</Animated.View>
      {badge ? (
        <View style={styles.roundActionBadge}>
          <Text style={styles.roundActionBadgeText}>{badge}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

// ── Settings-pane building blocks ──────────────────────────────────────────
//
// One grouped card per subject, with the caption OUTSIDE the surface. That is
// the iOS grouped-list convention and it earns its keep here: a caption inside
// the card competes with the first field's own label, and two labels stacked at
// the top of a surface is the thing that makes a settings screen feel dense.
//
// The group owns its dividers rather than each field carrying a border, so
// there is no `first`/`last` prop to thread through and no double hairline
// where two fields meet.
function SettingsGroup({caption, children}) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <>
      <Text style={styles.groupCaption}>{caption}</Text>
      <View style={styles.group}>
        {items.map((child, i) => (
          <React.Fragment key={i}>
            {i > 0 ? <View style={styles.groupDivider} /> : null}
            {child}
          </React.Fragment>
        ))}
      </View>
    </>
  );
}

/** A labelled field: name, control, and an optional line explaining the choice.
 *  The note sits UNDER the control, not under the label — it describes what the
 *  current selection does, so it has to be able to change with it. */
function Field({label, note, children}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
      {note ? <Text style={styles.fieldNote}>{note}</Text> : null}
    </View>
  );
}

/** A field whose control IS the row: a switch, or a link out to a sheet. Flat —
 *  the group provides the surface, so this must not draw its own. */
function SettingsRow({label, sub, trailing, warn, onPress}) {
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}: ${sub}` : label}
      style={styles.settingsRow}>
      <View style={styles.settingsRowText}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {sub ? (
          <Text
            style={[styles.fieldNote, warn && styles.fieldNoteWarn]}
            numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {trailing}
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
