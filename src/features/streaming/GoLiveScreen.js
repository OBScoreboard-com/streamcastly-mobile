import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Image,
  InteractionManager,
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
import {
  useOverlayStack,
  OverlayPicker,
  OverlayPlacementEditor,
  OverlayInspector,
  useOverlayScaleCap,
} from './overlays';
import {getCatalogItem} from '../../components/overlays/catalog';
import FrostedPanel from '../../components/ui/FrostedPanel';
// The panes and the app's modals share one blur recipe — see FrostedPanel.
import {PANEL_BLUR_AMOUNT, panelBlurType} from '../../components/ui/FrostedPanel';
import useDeviceOrientation from './useDeviceOrientation';
import {PlatformGlyph} from './platformIcons';
import {SPORTS, getSport, formatControls, formatValue, matchLengthKey, sampleScoreContext} from './scoring';
import {
  ORIENTATION,
  ORIENTATION_META,
  aspectFor,
  videoDimensions,
} from './orientation';
import {DEFAULT_OVERLAY_POSITION} from './overlayPosition';
import {switchCamera, setTorch, getCameraCapabilities, isRotationLocked} from './StreamingBridge';
import {deriveLensStops, formatLens} from './cameraLenses';
import CameraProStrip from './CameraProStrip';
import SportGlyph from '../onboarding/SportGlyph';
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
  LiveIcon,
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

// ── The four pages ─────────────────────────────────────────────────────────
//
// One screen, four panes side by side, with the LIVE pane among them and the
// camera running full-bleed under all of them. The SETTINGS and OVERLAYS panes
// sit on a blurred, dimmed version of the same feed rather than an opaque
// sheet, so the shot never goes away while you set the broadcast up — you are
// still framing while you choose graphics.
//
// This is what lets the LIVE pane stay minimal: everything that used to be a
// modal sheet stacked over the viewfinder (sport, format, quality, recording)
// now lives one swipe away instead.
//
// Order is left to right, so a finger moving RIGHT walks OVERLAYS then PREVIEW
// and a finger moving LEFT reveals SETTINGS. The panes are rendered from this
// order and nothing else encodes a side.
//
// PLACEMENT HAS NO PAGE OF ITS OWN — it happens HERE, on the viewfinder.
// It had two homes before this and both were the same mistake in different
// clothes: a transparent modal opened from the Overlays pane (which stacked it
// on the grid it came from), then a fourth pager page beyond Overlays (which
// fixed the stacking but kept the real problem). Arranging graphics anywhere
// other than the screen the operator broadcasts from means placing a board,
// leaving, and taking that screen's word for it. The layers are now dragged and
// pinched on the LIVE pane itself, over the running preview, where "what the
// viewer sees" and "what I am looking at" are the same picture.
const PAGE_OVERLAYS = 0;
const PAGE_LIVE = 1;
const PAGE_SETTINGS = 2;
const PAGE_COUNT = 3;

// For the dots' accessibility labels — the only place the pages need names.
const PAGE_LABEL = {
  [PAGE_OVERLAYS]: 'Overlays',
  [PAGE_LIVE]: 'Go live',
  [PAGE_SETTINGS]: 'Settings',
};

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
      isInteraction: false,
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

// How long a blurred Camera tab keeps its capture session before releasing it.
// Long enough that tab flips and a quick look at Streams never pay a session
// rebuild; short enough that the camera (and its privacy indicator) does not
// linger once the operator has actually left.
const TEARDOWN_GRACE_MS = 2000;

// How long focus-time housekeeping waits before running. Pressing the Camera
// tab used to fire the config reload, the destination check, the device-status
// read and the bandwidth probe all in the same beat as the switch itself —
// every one of them landing state updates into this (very large) screen while
// it was trying to appear. The camera start is NOT deferred: it is the
// content. Everything else can arrive a beat later without anyone noticing,
// and the probe's own cache makes the delay free.
const FOCUS_SETTLE_MS = 300;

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

  const sideways = device.isLandscape;

  // ── THE PICTURE TURNS WITH THE HAND ──────────────────────────────────────
  //
  // The layout does not rotate (see the orientation story below) and the
  // control glyphs counter-rotate so they stay upright in the operator's hands.
  // The PICTURE has to do the same thing, and for a while it was the one part
  // that did not: turning the phone gave the frame landscape proportions, but
  // it was still drawn upright against a portrait screen, so the operator —
  // now holding the phone sideways — was looking at a scoreboard lying on its
  // side. A monitor that has to be read with your head tilted is not one.
  //
  // So the composite (the camera box AND the graphics in it) takes exactly the
  // glyphs' rotation. Same mapping deliberately: everything on this screen that
  // stays upright in the hand turns by the same number, and a picture that
  // disagreed with the glyphs beside it would read as a bug in one of them.
  const previewRotation =
    device.orientation === 'landscape-right'
      ? 90
      : device.orientation === 'landscape-left'
      ? -90
      : 0;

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
  const pickedOverlays = overlayStore.stack;
  // The grid's tiles are a binary added/not-added per CATALOG item, so it wants
  // ids rather than instances. Memoised: it is a dependency of every memoised
  // tile, and a fresh array each render would re-render forty of them.
  const pickedOverlayIds = useMemo(
    () => pickedOverlays.map(o => o.catalogId),
    [pickedOverlays],
  );
  // The PREVIEW page edits this same store — which is what `overlays` in the
  // stream params is built from — so a graphic dragged there is burned exactly
  // where it was dropped, with no apply step in between.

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

  // ── THE FIRST FRAME IS THE VIEWFINDER, AND ONLY THE VIEWFINDER ──────────
  //
  // This is a LAZY tab: the first press on Camera pays this whole screen's
  // mount before react-navigation can switch to it, synchronously, on the JS
  // thread. That bill used to include all three panes — and the Overlays pane
  // renders the catalog grid, which is real SVG art per tile. So the tab simply
  // did not respond until it was done: no screen, no camera, no spinner, just a
  // tab that looked broken.
  //
  // The side panes are therefore not part of the first render. They mount once
  // interactions have settled, which is a frame or two later and long before
  // anyone can swipe to them. Their PLACEHOLDERS keep their width, so the
  // pager's geometry — and the `contentOffset` that opens it on LIVE — is
  // exactly the same either way.
  //
  // What this buys is the thing being asked for: the screen appears at once,
  // with the camera under it if it is ready and the waiting spinner over it if
  // it is not (see `cameraReady` / `cameraFallback`), rather than nothing at
  // all until everything is ready.
  //
  // AND IT CANNOT BE HELD HOSTAGE BY THE INTERACTION QUEUE. `runAfterInteractions`
  // fires only once every interaction handle is released, and Animated creates
  // one per animation unless told not to. This screen animates constantly — a
  // flip veil, glyphs turning, the primary settling — and an animation
  // interrupted mid-flight can leak its handle, at which point the queue never
  // drains and the callback never runs. That is a screen whose side panes are
  // permanently blank: not a crash, no error, just stuck.
  //
  // Two defences, because one of them is a guess about someone else's code:
  // every animation here now declares `isInteraction: false` so it never takes
  // a handle in the first place, and the timer below mounts the panes anyway if
  // the queue is jammed by something outside this file. Whichever fires first
  // wins; `done` keeps it to one state update.
  const [panesReady, setPanesReady] = useState(false);
  useEffect(() => {
    let done = false;
    const ready = () => {
      if (done) return;
      done = true;
      setPanesReady(true);
    };
    const handle = InteractionManager.runAfterInteractions(ready);
    // Long enough that the first frame is never contended, short enough that a
    // swipe cannot beat it.
    const timer = setTimeout(ready, 250);
    return () => {
      handle.cancel();
      clearTimeout(timer);
    };
  }, []);

  // Height of the bottom control panel, measured. The staged-overlay frame is
  // fitted into the band above it — see `stagedBox`.
  const [panelH, setPanelH] = useState(0);

  // ── The staged overlays, on the viewfinder ───────────────────────────────
  //
  // THE GRAPHICS ARE SHOWN — AND ARRANGED — HERE, over the shot, exactly where
  // they will burn in. This box is the encoded frame's rect on screen, and it is
  // what `OverlayPlacementEditor` lays its draggable layers into.
  //
  // GEOMETRY IS THE POINT: the encoded picture is 16:9 or 9:16 while the screen
  // is ~19.5:9, so the frame that actually goes out is a box, not the screen —
  // a graphic drawn to the screen's own edges would sit outside it.
  //
  // IT IS FITTED TO WHAT CAN BE SEEN, NOT TO THE SCREEN. Sized against the full
  // root and centred there, the frame ran from under the status bar to behind
  // the control panel and the tab bar — so a graphic placed low in the frame,
  // which is where a scoreboard usually goes, was hidden behind the GO LIVE
  // button on the one screen meant to show it. The band between the safe area
  // and the top of the panel is the only part of this screen that is actually
  // looked at, so the frame is fitted into THAT and centred in it: a smaller
  // picture, whole, instead of a full-size one with its most-used edge cut off.
  //
  // The cost is that it no longer maps 1:1 onto the camera's centre crop, which
  // is the honest trade — it is a monitor of what goes out, and a monitor that
  // clips the lower third is not one. The Preview page, whose whole job IS
  // judging a graphic against the real shot, keeps the untouched fit.
  //
  // `panelH` is measured rather than assumed: the panel grows when the button is
  // armed and the broadcast card appears, when the PRO strip opens, and it is a
  // different shape again held sideways.
  //
  // No border, no ticks, no crop tag: the frame guide that used to live here was
  // removed by request as permanent chrome over the shot (see the note on the
  // middle pane below), and this puts back the part that is content rather than
  // instrumentation. Nothing renders at all until something has been added, so a
  // cold start — camera up, court being framed — pays nothing for it.
  //
  // PLACED FROM `root`, NOT BY FLEX. The box computes its own top-left rather
  // than being centred inside the pane: every other child of the LIVE pane is
  // absolutely positioned, so what that pane's own height resolves to is not
  // something this should depend on — centring inside it silently top-aligned.
  const stagedBox = useMemo(() => {
    const ar = aspectFor(orientation);
    // The visible band: below the safe area, above the panel. A little breathing
    // room at each end so the frame is not wedged against either.
    const top = insets.top + 8;
    const avail = Math.max(0, root.height - panelH - top - 8);

    // FITTED IN THE SPACE THE BOX WILL OCCUPY ONCE TURNED. A rotated box swaps
    // which screen edge each of its sides has to clear, so fitting it upright
    // and then rotating it is how a landscape picture ends up as a 440×247
    // strip across a screen with 400pt of unused height above and below it.
    // Fitting against the swapped extents instead lets the same picture fill
    // the screen the way the operator is now holding it.
    const turned = previewRotation !== 0;
    const limitW = turned ? avail : root.width;
    const limitH = turned ? root.width : avail;
    const w = Math.floor(Math.min(limitW, limitH * ar));
    const h = Math.round(w / ar);
    // Centred on the band either way: RN rotates a view about its own centre,
    // so an upright box centred here is a turned box centred in the same place.
    return {
      width: w,
      height: h,
      left: Math.round((root.width - w) / 2),
      top: Math.round(top + (avail - h) / 2),
    };
  }, [root.width, root.height, panelH, insets.top, orientation, previewRotation]);

  // The transform both halves of the composite wear. Kept as a style object so
  // the camera and the graphics can never be handed different numbers.
  const previewTurn = useMemo(
    () => (previewRotation ? {transform: [{rotate: `${previewRotation}deg`}]} : null),
    [previewRotation],
  );

  const gestures = useCameraGestures({
    minZoom: caps?.minZoom ?? 1,
    maxZoom: Math.min(caps?.maxZoom ?? 5, 10),
    // No onSwipeLeft here: the pager IS the horizontal gesture on this screen,
    // and a second reader of the same drag would fight it. The live screen,
    // which has no pager, still uses the swipe to open its overlay panel.
    onDoubleTap: () => handleFlip(),
    // The touch surface is the whole screen; the FEED is only the frame box, so
    // a tap has to be normalised against the box or focus lands off-picture.
    previewRect: stagedBox,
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
    Animated.timing(holdAnim, {toValue: 1, duration: 180, useNativeDriver: true, isInteraction: false}).start();
    holdTimerRef.current = setTimeout(() => {
      Animated.timing(holdAnim, {toValue: 0, duration: 260, useNativeDriver: true, isInteraction: false}).start(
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

  // WHICH GRAPHIC IS BEING PLACED, owned here rather than inside the placement
  // editor. On a viewfinder the thing that CLEARS a selection is a tap on the
  // shot — which is tap-to-focus, and that press belongs to this screen. A
  // selection the editor owned privately could be set but never dismissed
  // without adding a second full-screen press surface that would swallow focus.
  const [placing, setPlacing] = useState(null);

  // ── EDIT MODE ────────────────────────────────────────────────────────────
  //
  // A MODE, because the two jobs want the same screen and the same fingers.
  // The graphics are always drawn on the shot — that is the operator's monitor
  // of what goes out — but until EDIT is tapped on the camera rail they are not
  // touchable, so framing a court cannot pick up a scoreboard by accident, and
  // the control panel stays what it is at rest: readiness, the go-live button
  // and the two panes either side of it.
  //
  // Tapping EDIT hands the whole bottom panel to the selected layer instead.
  // That is the trade the mode buys: the layer controls used to FLOAT over the
  // panel, so at the moment of an edit the screen carried two stacked control
  // surfaces — one of them a live GO LIVE button — over a shot the operator was
  // trying to judge a graphic against. One panel, one job at a time.
  //
  // AND IT CLEARS THE SCREEN. The pager, its dots, the Advanced button and the
  // whole camera rail are all chrome for setting the BROADCAST up; none of it
  // belongs to placing a graphic, and every piece of it sits over the picture
  // that graphic is being judged against. See the note by the rail.
  const [editing, setEditing] = useState(false);
  // Mirrored into a ref for `holdPager`, which is handed to the placement
  // editor and must stay referentially stable — see the note there.
  const editingRef = useRef(editing);
  editingRef.current = editing;
  // Nothing to edit once the last graphic is removed (the picker is a swipe
  // away and the stack is filtered when the sport changes), and a mode with no
  // subject is a panel of spent buttons.
  useEffect(() => {
    if (!pickedOverlays.length) setEditing(false);
  }, [pickedOverlays.length]);
  const endEditing = useCallback(() => {
    setEditing(false);
    setPlacing(null);
  }, []);
  // AND IT ENDS WITH THE PANE. Edit mode is a mode of the VIEWFINDER — it hands
  // that pane's panel to a graphic — so it has no meaning anywhere else, and
  // leaving it on was its own bug: pick a board on the Overlays pane, swipe
  // back, and the middle pane opened on the layer inspector instead of on
  // READY. The mode outlived the visit that started it. Same rule the arm
  // follows (see the effect that stands `armed` down on `page`), for the same
  // reason: a state the operator set while looking at one screen should not be
  // waiting for them on another. Coming back in is one tap on EDIT, which is
  // now the ONLY way in — the Overlays pane's button turns the page and leaves
  // the mode alone, so nothing can arrive here already editing.
  useEffect(() => {
    if (page !== PAGE_LIVE) endEditing();
  }, [page, endEditing]);
  // Entering the mode with exactly ONE graphic in the stack opens with it
  // already selected: there is only one thing the mode could be about, and a
  // panel of spent buttons asking the operator to tap the board they just came
  // here for is a step that exists only because the code did not look. With
  // several, the choice is real and the hint asks for it.
  const beginEditing = useCallback(() => {
    setEditing(true);
    // The PRO strip is manual CAMERA control and it lives in the panel edit
    // mode takes over. Closed rather than hidden: its own button goes with the
    // rail, so a strip left open would be a tier of controls in the panel with
    // nothing on screen able to dismiss it.
    setProOpen(false);
    setPlacing(p => p ?? (pickedOverlays.length === 1 ? pickedOverlays[0].instanceId : null));
  }, [pickedOverlays]);
  const toggleEdit = useCallback(() => {
    if (editing) endEditing();
    else beginEditing();
  }, [editing, endEditing, beginEditing]);

  // A drag on a graphic in Preview and a swipe to the next page are the same
  // gesture, and the pager is the one that wins by default — a board dragged
  // sideways turned the page instead of moving. So the editor holds the pager
  // still for the length of a placement touch, from the moment a finger lands
  // on a graphic (before the pan recogniser has anything to start from) to the
  // moment it lifts.
  //
  // IMPERATIVE, not a state flip: this is per-touch, and re-rendering a screen
  // this size twice a drag to change one boolean prop is a cost the gesture
  // would feel. `setNativeProps` reaches the ScrollView directly.
  //
  // It has to read EDIT MODE as well, through a ref rather than a dependency so
  // the callback stays stable for the editor holding it: in edit mode the pager
  // is locked outright (`scrollEnabled={!editing}` below), and a release that
  // handed scrolling back unconditionally would quietly unlock it after the
  // first drag — the mode's own lock undone by the gesture it exists for.
  const holdPager = useCallback(held => {
    pagerRef.current?.setNativeProps({scrollEnabled: !held && !editingRef.current});
  }, []);

  // ── Opening on the LIVE pane ─────────────────────────────────────────────
  //
  // A paged ScrollView starts at offset 0, and offset 0 is PREVIEW. So the app
  // opened on the placement page for the frames it took the imperative scroll to
  // land, then slid to the viewfinder — the screen appearing to start somewhere
  // it does not. (It was always doing this; while page 0 was the overlay grid it
  // read as a flicker rather than as the wrong screen.)
  //
  // TWO THINGS FIX IT, because neither is enough alone:
  //   1. `contentOffset` on the pager, which is a starting position rather than
  //      a scroll — no frame exists at 0 for it to be seen at. The old comment
  //      here said the width was not known on the first render; that stopped
  //      being true when the pager was gated on `pageW > 0`, so by the time it
  //      mounts at all the number is real. It is not honoured everywhere,
  //      though, which is why it is not the whole answer.
  //   2. `positioned` — the pager stays invisible until the offset is known to
  //      be right. A frame of camera with no controls is a screen still coming
  //      up; a frame of the WRONG PAGE is a screen that jumped.
  //
  // Only the FIRST measurement opens on LIVE. A later width change (a split
  // view, an iPad resize) re-aligns to whichever page is showing, because a
  // paged offset computed against the old width lands between pages.
  const [positioned, setPositioned] = useState(false);
  useEffect(() => {
    if (!pageW) return;
    const target = centredRef.current ? page : PAGE_LIVE;
    centredRef.current = true;
    // Next frame: the ScrollView has to have laid its content out first, or the
    // offset is applied against a zero-width canvas and silently lands at 0.
    const id = requestAnimationFrame(() => {
      pagerRef.current?.scrollTo({x: target * pageW, animated: false});
      scrollX.setValue(target * pageW);
      setPositioned(true);
    });
    return () => cancelAnimationFrame(id);
    // `page` deliberately absent: this re-aligns on WIDTH changes, and reacting
    // to page here would fight goToPage's own animated scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageW, scrollX]);

  // ── The blur is only mounted when something needs it ────────────────────
  //
  // The side panes' backdrop is a real UIVisualEffectView over a LIVE CAMERA
  // FEED, and it used to be mounted for the whole life of the screen, faded to
  // opacity 0 on the viewfinder. Opacity 0 is not free for a backdrop filter:
  // CoreAnimation can still sample and blur what is beneath it, so the phone
  // was blurring 30 camera frames a second to show none of them — on the one
  // page where the camera is the whole point.
  //
  // Mounted while the pager is MOVING or settled anywhere but LIVE, not merely
  // while `page` says a side pane: `page` only updates at momentum end, so
  // gating on it alone would pop the blur in at the end of every swipe instead
  // of it being there as the pane arrives. Cleared only on momentum end, which
  // fails safe — a missed event leaves it mounted, which costs, where the
  // reverse would flash.
  const [pagerMoving, setPagerMoving] = useState(false);
  const blurMounted = pagerMoving || page !== PAGE_LIVE;

  const goToPage = useCallback(
    i => {
      if (!pageW) return;
      setPagerMoving(true);
      setPage(i);
      pagerRef.current?.scrollTo({x: i * pageW, animated: true});
    },
    [pageW],
  );

  // The side panes ride on a blurred, dimmed copy of the live feed. Opacity is
  // driven straight off the scroll offset on the native thread, so the blur
  // arrives WITH the finger rather than after it — that continuity is most of
  // what makes the swipe feel like moving one surface rather than opening a
  // modal. LIVE takes none of it: it is the viewfinder, and also where graphics
  // are judged against the actual picture, both of which a defocused or dimmed
  // feed would lie about.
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

  // The docked inspector's size ceiling. It reads the SAME measurements the
  // pinch caps itself with (overlays/OverlayPlacementEditor#useOverlayScaleCap)
  // — two ceilings from two measurements is how a stepper and a pinch end up
  // disagreeing about what fits the broadcast frame.
  const {measure: measureLayer, fitFor} = useOverlayScaleCap(
    stagedBox.width,
    stagedBox.height,
    orientation,
  );
  const placingInst = useMemo(
    () => pickedOverlays.find(o => o.instanceId === placing) || null,
    [pickedOverlays, placing],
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

  // WHAT A SIDEWAYS HOLD DOES CHANGE: the bottom panel's arrangement.
  //
  // The window stays portrait (the rule above), but a phone held in landscape
  // is being used to frame a wide shot on a tall screen, and the panel that
  // was a comfortable three tiers in the hand is now a slab across the most
  // useful part of the frame. So while the hold is sideways the panel goes
  // TWO-COLUMN — the status line and the fact chips on the left, the broadcast
  // card on the right — and the primary drops its word for an upright glyph.
  // Nothing moves side to side and nothing rotates: the button stays where the
  // thumb left it, it just stops being 190pt of horizontal text.

  // ── Camera lifecycle ────────────────────────────────────────────────────
  // Live preview while this tab is focused; handed back when it isn't, so the
  // Streams tab and the live screen can take the camera without contention.
  // THE TEARDOWN IS DEFERRED, NOT IMMEDIATE. Blur used to stop the capture
  // session on the spot, so every Streams→Camera flip paid a full native
  // session rebuild — which is most of what "the camera tab lags" was. Now the
  // teardown waits TEARDOWN_GRACE_MS; a refocus inside the window cancels it,
  // startPreview's already-running fast path re-posts the session-ready
  // notification, and the picture is simply still there. Leave for longer than
  // the grace and the session is released exactly as before (privacy dot,
  // battery, heat — the camera must not run while the app sits on Streams).
  //
  // The torch is turned off NATIVELY at blur: the immediate teardown used to
  // kill it as a side effect, and a lamp that keeps burning through the grace
  // window because the session it rides on now outlives the screen would be a
  // regression no one asked for.
  const teardownTimerRef = useRef(null);
  const cancelPendingTeardown = useCallback(() => {
    if (teardownTimerRef.current) {
      clearTimeout(teardownTimerRef.current);
      teardownTimerRef.current = null;
    }
  }, []);
  // A pending teardown must not outlive the component: flush it immediately on
  // a real unmount, or the camera leaks until the timer fires into nothing.
  useEffect(
    () => () => {
      if (teardownTimerRef.current) {
        clearTimeout(teardownTimerRef.current);
        teardownTimerRef.current = null;
        previewFns.current.stopStream();
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      // Refocused inside the grace window: the session was never torn down and
      // the feed is still attached — nothing to rebuild, nothing to show a
      // spinner for. `cameraReady` was left true for the same reason.
      cancelPendingTeardown();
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
        // The torch dies with the SCREEN, not with the session — see above.
        setTorch(false);
        setTorchOn(false);
        // Skip the teardown when the live screen is taking over — see
        // handingOverRef above.
        if (!handingOverRef.current) {
          teardownTimerRef.current = setTimeout(() => {
            teardownTimerRef.current = null;
            previewFns.current.stopStream();
            // Only now is the feed actually gone. Flipping this at blur made
            // every quick return open on a spinner over a picture that had
            // never left.
            setCameraReady(false);
          }, TEARDOWN_GRACE_MS);
        }
      };
      // Intentionally empty: start on focus, stop on blur, and nothing else.
    }, [cancelPendingTeardown]),
  );

  // ── Config ──────────────────────────────────────────────────────────────
  // Re-read on every focus: the user may have just added a destination in
  // Settings, and coming back to a stale "not configured" would be a lie.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      // Deferred past the tab switch — see FOCUS_SETTLE_MS.
      const settle = setTimeout(async () => {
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
      }, FOCUS_SETTLE_MS);
      return () => {
        cancelled = true;
        clearTimeout(settle);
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
      let id = null;
      const readDevice = async () => {
        const s = await readDeviceStatus();
        if (!cancelled) setDeviceStatus(s);
      };
      // First read deferred past the tab switch; the interval starts with it.
      const settle = setTimeout(() => {
        readDevice();
        id = setInterval(readDevice, DEVICE_POLL_MS);
      }, FOCUS_SETTLE_MS);
      return () => {
        cancelled = true;
        clearTimeout(settle);
        if (id) clearInterval(id);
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
      // Deferred: `runProbe` sets `probing` SYNCHRONOUSLY, which was a full
      // re-render of this screen in the same frame as the tab switch — for a
      // probe whose result is cached for two minutes anyway.
      const settle = setTimeout(() => runProbe(false), FOCUS_SETTLE_MS);
      return () => clearTimeout(settle);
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
      Animated.timing(flipVeil, {toValue: 1, duration: 90, useNativeDriver: true, isInteraction: false}),
      Animated.delay(70),
      Animated.timing(flipVeil, {toValue: 0, duration: 260, useNativeDriver: true, isInteraction: false}),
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
      isInteraction: false,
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
      isInteraction: false,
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
      isInteraction: false,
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
  //
  // `editing` is in here for a different reason: edit mode takes the panel the
  // armed card and the Cancel live in, so an arm that survived it would be a
  // review state with nothing left on screen to review.
  const destKey = `${destination?.platform?.id ?? ''}:${destination?.account?.name ?? ''}`;
  useEffect(() => {
    setArmed(false);
  }, [page, editing, sport, destKey, formatMode, resLabel, fps, bitrate, adaptive, recordLocally]);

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

  // ── The panel's pieces ───────────────────────────────────────────────────
  //
  // Built once here and PLACED by the two arrangements below, rather than
  // written twice. They are the same controls either way — a sideways hold
  // changes where they sit, never what they are or what they say, so a
  // duplicated tree would only be two things to keep in step.
  const readinessStrip = (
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
  );

  // WHERE — the headline fact, and the one that costs the most to get wrong.
  // Platform on its own line, account and privacy under it. Tapping opens the
  // destination sheet.
  const destinationRow = (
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
          style={[styles.cardTitle, !configured && !checking && styles.cardCaptionWarn]}
          numberOfLines={1}>
          {platformLabel}
        </Text>
        <Text
          style={[styles.cardCaption, !configured && !checking && styles.cardCaptionWarn]}
          numberOfLines={1}>
          {destDetail}
        </Text>
      </View>
      <ChevronRightIcon size={18} color="#8A97A5" />
    </TouchableOpacity>
  );

  // WHAT it will be called.
  const titleRow = (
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
  );

  // HOW — the rest of the pre-flight, each fact a chip that opens the pane
  // that owns it. Chips rather than a paragraph because these are scanned, not
  // read: the operator is checking that nothing has drifted since last time,
  // and a wrong one has to be findable in a glance.
  const factChips = preflightFacts.map(f => (
    <TouchableOpacity
      key={f.key}
      activeOpacity={0.75}
      onPress={() => goToPage(f.to)}
      accessibilityRole="button"
      accessibilityLabel={`${f.label}. Change`}
      style={styles.fact}>
      <Text style={[styles.factText, f.muted && styles.factTextMuted]} numberOfLines={1}>
        {f.label}
      </Text>
      <ChevronRightIcon size={11} color="#61707F" />
    </TouchableOpacity>
  ));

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
      <CameraPreviewView
        // SIZED TO THE BROADCAST FRAME, not to the screen. The feed and the
        // graphics now occupy exactly the same box, so the viewfinder is a
        // literal monitor of what goes out — turn the phone and the picture
        // becomes the 16:9 one a viewer will get, letterboxed on the root's
        // black rather than filling a portrait screen with a shot that is not
        // the shot. Until the box has been measured it stays full-bleed: a
        // camera with no established size attaches its layer at 0x0 and renders
        // black forever (see `camera` in the styles — that failure is silent
        // and device-only).
        style={stagedBox.width > 0 ? [styles.cameraBox, stagedBox, previewTurn] : styles.camera}
        // Which way the ENCODE is going out. The interface here is pinned
        // portrait, so the native view cannot work this out for itself — see
        // CameraPreviewManager.swift.
        broadcastOrientation={orientation}
      />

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

      {/* Blurred, dimmed copy of the feed that OVERLAYS and SETTINGS ride on.
          One layer for both of them, faded by scroll position, so the
          transition is continuous in either direction and there is nothing to
          mount or unmount mid-swipe. LIVE and PREVIEW take none of it — see
          `sideOpacity`. Never interactive: the panes above it own touch. */}
      <Animated.View
        style={[StyleSheet.absoluteFill, {opacity: sideOpacity}]}
        pointerEvents="none">
        {BLURS && blurMounted ? (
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
          // The pages are held still for as long as edit mode is on. A sideways
          // drag in here is a graphic being moved, and the two gestures are the
          // same one — the editor already takes the pager away for the length
          // of a touch (`holdPager`), which leaves only the drags that START on
          // bare shot, and those are the ones that used to turn the page out
          // from under an operator halfway through arranging a board.
          scrollEnabled={!editing}
          // Where the pager STARTS, rather than somewhere it scrolls to — and
          // hidden until that is confirmed. Both are about opening on LIVE
          // rather than on whichever page happens to sit at offset 0; see the
          // note by `positioned`.
          contentOffset={{x: PAGE_LIVE * pageW, y: 0}}
          style={[StyleSheet.absoluteFill, !positioned && styles.pagerHidden]}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => setPagerMoving(true)}
          onScroll={Animated.event([{nativeEvent: {contentOffset: {x: scrollX}}}], {
            useNativeDriver: true,
      isInteraction: false,
          })}
          onMomentumScrollEnd={e => {
            setPage(Math.round(e.nativeEvent.contentOffset.x / pageW));
            setPagerMoving(false);
          }}>
          {/* ── LEFT: overlays, over the live feed ──
              THE LIBRARY ITSELF, not a way to reach it. This pane used to be
              the layer editor with an "Add overlay" button that opened the
              library in a modal on top of it, which meant the graphics — the
              thing being chosen — sat two taps behind a menu, and the first
              thing a new operator saw was an empty list. Tapping a tile adds,
              tapping it again removes, and WHERE each one sits is the next step
              rather than a set of anchor chips: Preview puts them on the actual
              shot to be dragged. See overlays/OverlayPicker.js. */}
          <View style={[styles.pane, {width: pageW}]}>
            {!panesReady ? null : (
            <View style={[styles.paneBody, {paddingTop: insets.top + 10, paddingBottom: TAB_BAR_SPACE + insets.bottom + 10}]}>
              <OverlayPicker
                sport={sport}
                addedIds={pickedOverlayIds}
                onAdd={overlayStore.addOverlay}
                onRemove={overlayStore.removeByCatalogId}
                header={
                  <View style={styles.pickerHead}>
                    <Text style={styles.paneTitle}>Overlays</Text>
                    <Text style={styles.paneSub}>
                      Tap to add or remove. Everything you pick is burned into the
                      broadcast from the first frame.
                    </Text>
                  </View>
                }
              />
              {/* The way from WHICH to WHERE. Pinned under the grid rather than
                  scrolling with it: it is the step after browsing, and an
                  operator who has just added a board should not have to scroll
                  43 tiles back to find it. It goes to the VIEWFINDER, which is
                  both where the graphics now are and where the next swipe
                  leads — a button and a gesture that land somewhere different
                  would be two ways forward, not one. Disabled with a reason on
                  it when the stack is empty: the shot is still one swipe away,
                  but there is nothing on it to place and a button should not
                  promise otherwise. */}
              <TouchableOpacity
                // TURNS THE PAGE, NOTHING ELSE. It used to enter edit mode on
                // the way, on the reasoning that a button saying "place" should
                // arrive able to place. By request that is wrong: EDIT is a mode
                // of the viewfinder and the pencil is the only thing that opens
                // it, so arriving from here with a graphic already picked up —
                // the panel replaced, the rail gone — is the screen deciding
                // something the operator did not ask for. They came to SEE the
                // graphics on the shot; moving them is a second decision, and it
                // has its own button. The label was changed to match rather than
                // leaving the promise on it.
                onPress={() => goToPage(PAGE_LIVE)}
                disabled={!pickedOverlays.length}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={
                  pickedOverlays.length
                    ? `Show ${pickedOverlays.length} overlays on the shot`
                    : 'Add an overlay to see it on the shot'
                }
                accessibilityState={{disabled: !pickedOverlays.length}}
                style={[styles.previewCta, !pickedOverlays.length && styles.previewCtaOff]}>
                <LayersIcon size={18} color="#FFFFFF" />
                <Text style={styles.previewCtaText}>
                  {pickedOverlays.length
                    ? `Show on the shot (${pickedOverlays.length})`
                    : 'Add an overlay to see it'}
                </Text>
              </TouchableOpacity>
            </View>
            )}
          </View>

          {/* ── MIDDLE: the viewfinder and GO LIVE ── */}
          <View style={[styles.pane, {width: pageW}]}>
            {/* Gesture surface: tap to focus, pinch to zoom. It lives INSIDE
                this pane so the pager owns horizontal drags and the two never
                argue; the pane is screen-sized, so the coordinates it measures
                still map onto the full-bleed preview underneath.

                A TAP ON THE SHOT ALSO DESELECTS. Placement lives on this screen
                now, so a selection needs somewhere to be dismissed — and on a
                viewfinder that is the same gesture as "focus here". Adding a
                second full-screen press surface for it would have swallowed
                tap-to-focus, which is why the selection is held by this screen
                rather than privately by the editor. */}
            <View
              style={styles.gestureLayer}
              onLayout={gestures.onLayout}
              {...gestures.panHandlers}>
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={e => {
                  setPlacing(null);
                  gestures.focusAtEvent(e);
                }}
                accessibilityLabel="Tap to focus"
              />
            </View>

            {/* THE STAGED GRAPHICS, ON THE SHOT AND DRAGGABLE — see `stagedBox`
                for the geometry. Declared AFTER the gesture surface on purpose:
                the topmost view is hit first, so a touch that lands on a graphic
                has to reach the graphic, and everything else falls through
                (`box-none`) to focus and zoom underneath. Everything declared
                below this — the rail, Advanced, the control panel — still paints
                over it, because a button the operator needs must never end up
                behind a title card. */}
            {pickedOverlays.length && stagedBox.width > 0 ? (
              <OverlayPlacementEditor
                overlay={overlayStore}
                context={overlayPreviewContext}
                orientation={orientation}
                box={stagedBox}
                // The same turn the camera under it wears — and the number the
                // editor needs to map a finger's travel back into frame space.
                turn={previewTurn}
                rotation={previewRotation}
                selected={placing}
                onSelect={setPlacing}
                // OFF until EDIT is tapped on the rail: the graphics are drawn
                // on the shot either way, but only edit mode makes them
                // touchable — otherwise every tap-to-focus on a court behind a
                // scoreboard picks the scoreboard up instead.
                editable={editing}
                // The layer controls are DOCKED in the panel below rather than
                // floated over it — see the edit-mode note by `editing`.
                inspector={false}
                onMeasure={measureLayer}
                onGestureActive={holdPager}
              />
            ) : null}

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

            {/* ── EDIT MODE CLEARS THE SHOT ────────────────────────────────
                Everything from here to the control panel is chrome for setting
                the BROADCAST up — Advanced, the camera rail, and (below) the
                page dots and the pager itself. None of it is edit mode's, and
                all of it sits over the picture a graphic is being placed
                against, which is the one judgement this mode exists to make. So
                while `editing` is on the screen is the shot, the graphics and
                the inspector, and nothing else. The way out is the inspector's
                Done, which is a labelled control in the panel the operator is
                already looking at — not another glyph over the frame. */}

            {/* Advanced setup — the escape hatch to the full form (teams, simulcast,
                hand-tuned encode). A quiet corner control: everything the common
                path needs lives in the broadcast card below. */}
            {editing ? null : (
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
            )}

            {/* Camera rail — flip, torch and the real lens set, thumb-reachable
                on the right edge. CAMERA controls only: the overlays button used
                to live at its head, and moving it into the action row put it
                beside the thing it affects (what goes out) instead of beside the
                things that change the shot. Anchored to the safe area; it clears
                the Advanced button and the page dots opposite it. */}
            {editing ? null : (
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

              {/* EDIT — the way into placement, under PRO. It belongs on this
                  rail and not in the action row below: the row is about the
                  BROADCAST (where it goes, what it carries), the rail is what
                  you reach for while looking at the shot, and arranging
                  graphics on the picture is that.

                  A GLYPH, not the word. Four letters turned 90° are unreadable
                  in the time anyone gives them, which is why only `1×` and
                  `PRO` are text on this rail (CLAUDE.md → the viewfinder does
                  not rotate). Spent when there is nothing to place: the panel
                  it opens would be a row of dead buttons.

                  It is a way IN and not a toggle: the rail it lives on is gone
                  once the mode is on, so `editing` here is only ever false. The
                  lit state and the "Done editing" label are kept for the frame
                  or two between the tap and the rail unmounting, and because
                  `toggleEdit` is still the honest handler for a control whose
                  meaning is "switch this mode". */}
              <TouchableOpacity
                onPress={toggleEdit}
                disabled={!pickedOverlays.length}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityState={{selected: editing, disabled: !pickedOverlays.length}}
                accessibilityLabel={
                  !pickedOverlays.length
                    ? 'Add an overlay to place it'
                    : editing
                    ? 'Done editing overlays'
                    : 'Edit overlay placement'
                }
                style={[
                  styles.railBtn,
                  editing && styles.railBtnOn,
                  !pickedOverlays.length && styles.railBtnOff,
                ]}>
                <Animated.View style={glyphRot}>
                  <EditIcon size={17} color={editing ? '#FFFFFF' : '#F5F8FB'} />
                </Animated.View>
              </TouchableOpacity>
            </View>
            )}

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
              // Measured because the staged-overlay frame is fitted ABOVE it —
              // see `stagedBox`. Its height is not a constant: the card appears
              // when the button is armed, the PRO strip opens, and the sideways
              // arrangement is a different shape altogether.
              onLayout={e => setPanelH(e.nativeEvent.layout.height)}
              style={[
                styles.bottom,
                sideways && styles.bottomLand,
                // The tab bar FLOATS (absolutely positioned pill), so unlike the old
                // docked bar it reserves no layout space — `bottom: 0` now means the
                // true screen edge, and the pill would sit on top of the GO LIVE
                // button. Reserve its footprint here instead.
                {paddingBottom: TAB_BAR_SPACE + Math.max(insets.bottom, 10)},
              ]}>
              {proOpen ? <CameraProStrip key={cameraGen} caps={caps} /> : null}

              {/* The broadcast card — WHO and WHERE, shown only once the button
                  is armed (or when there is no destination yet and it has to
                  say so). Prism does the same, and it is the right call: at rest
                  the middle pane is a viewfinder and a button, and the card
                  appears exactly at the moment it becomes the thing you must
                  check — "am I about to publish this, there?". The Settings
                  pane's Broadcast group states the same facts for anyone who
                  wants them without arming.

                  TWO ARRANGEMENTS, one set of controls. Held upright the panel
                  stacks — status line, then card, then button — because a
                  portrait phone has height to spend and reading down a column
                  is how the check is made. Held SIDEWAYS the same panel would
                  be four stacked tiers across the middle of a wide shot, so it
                  goes two-column instead: the facts (status + chips) on the
                  left, the card (where + what) on the right, which is roughly
                  half the height for the same information.

                  NONE OF IT IN EDIT MODE. The panel has one subject at a time,
                  and in edit mode that subject is the selected graphic — see
                  the inspector at the end of this panel. */}
              {editing ? null : sideways ? (
                <View style={styles.landTop}>
                  <View style={styles.landCol}>
                    {readinessStrip}
                    {armVisible ? (
                      <Animated.View style={[styles.landFacts, armStyle]}>
                        {factChips}
                      </Animated.View>
                    ) : null}
                  </View>
                  {armVisible ? (
                    <Animated.View style={[styles.card, styles.landCard, armStyle]}>
                      {destinationRow}
                      <View style={styles.cardDivider} />
                      {titleRow}
                    </Animated.View>
                  ) : null}
                </View>
              ) : (
                <>
                  {readinessStrip}
                  {armVisible ? (
                    <Animated.View style={[styles.card, armStyle]}>
                      {destinationRow}
                      <View style={styles.cardDivider} />
                      {titleRow}
                      <View style={styles.cardDivider} />
                      <View style={styles.factRow}>{factChips}</View>
                    </Animated.View>
                  ) : null}
                </>
              )}

              {/* ── The action row ──────────────────────────────────────────
                  A small centred primary flanked by the two side panes, instead
                  of one full-width bar. Three things follow from that shape:

                  · the button stops dominating a screen whose subject is the
                    shot behind it, and the eye lands on the picture first;
                  · the panes get a VISIBLE way in. They were reachable only by
                    swiping or by tapping a 6pt page dot, which is a gesture and
                    a hairline — neither is an affordance;
                  · the two icons balance the button, so a centred control does
                    not read as an orphan floating in the middle of the bar.

                  IN EDIT MODE THIS ROW IS THE INSPECTOR INSTEAD. Overlays,
                  READY and Settings all go: none of them is what the operator
                  is doing, and leaving a live GO LIVE button under the thumb
                  that is dragging a scoreboard around is the accident the
                  arm-then-commit pattern exists to prevent. The way back is the
                  inspector's own Done — and the lit EDIT button on the rail,
                  which is where the mode was entered. */}
              {editing ? (
                <OverlayInspector
                  overlay={overlayStore}
                  selected={placing}
                  // Which arrangement the buttons edit: turning the phone hands
                  // them the other one, and neither can disturb the other.
                  orientation={orientation}
                  // The same ceiling and geometry the pinch works from — see
                  // `fitFor`.
                  fit={fitFor(placingInst)}
                  onDone={endEditing}
                  docked
                />
              ) : (
                <View style={[styles.actionRow, sideways && styles.actionRowLand]}>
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
                        // Sideways: a square, not a 190pt bar. The word is what
                        // made it that wide, and the word is the one thing a
                        // sideways reader cannot use.
                        sideways && styles.primaryLand,
                        !configured
                          ? styles.primarySetup
                          : armed
                          ? styles.primaryArmed
                          : styles.primaryIdle,
                        preparing && styles.primaryBusy,
                      ]}>
                      {preparing ? (
                        <ActivityIndicator
                          size="small"
                          color={sideways && !armed ? '#0B0E13' : '#FFFFFF'}
                        />
                      ) : null}
                      {/* HELD SIDEWAYS THE WORD BECOMES A GLYPH. A 190pt READY
                          turned 90° in the reader's head is unreadable in the
                          time anyone gives it, so the label goes and the state is
                          carried by the fill alone — white at rest, red armed,
                          amber when there is no destination — which is what the
                          eye reads first on this button anyway. The glyph
                          counter-rotates with the phone like every other one on
                          the screen, so it lands upright in the operator's hands.
                          The accessibility label is unchanged: it still says
                          which state the button is in and what a press does. */}
                      {sideways ? (
                        preparing ? null : (
                          <Animated.View style={glyphRot}>
                            {configured ? (
                              <LiveIcon
                                size={24}
                                color={armed ? '#FFFFFF' : '#0B0E13'}
                              />
                            ) : (
                              <GlobeIcon size={24} color="#0B0E13" />
                            )}
                          </Animated.View>
                        )
                      ) : (
                        <Text
                          style={[
                            styles.primaryText,
                            armed && !preparing && styles.primaryTextOnDark,
                          ]}>
                          {ctaLabel}
                        </Text>
                      )}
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
              )}

              {/* The way out, centred under the button and nowhere else. A hot
                  go-live button with no visible exit is how an accidental
                  broadcast happens, and burying the exit in a corner is the same
                  thing with extra steps. */}
              {!editing && armed && !preparing ? (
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
            {!panesReady ? null : (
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
                {/* BROADCAST FIRST. Destination is the only setting here
                    that can BLOCK going live, the only one that warns, and the
                    only one unset by default — and it used to be two full
                    swipes down. These two stay as SHEETS behind a row: the
                    destination sheet reaches the network and the details sheet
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

                <SettingsGroup
                  caption="Match"
                  beforeCard={
                    <SportRail sports={sports} selected={sport} onSelect={pickSport} />
                  }>
                  {/* Game format, straight off the sport registry rather than a
                      hardcoded picker — every control names a key the sport's
                      own engine already reads (scoring/index.js#formatControls),
                      so a sport with no such control simply renders none. */}
                  {gameControls.map(c => (
                    <FormatControl
                      key={c.key}
                      label={c.label}
                      options={c.options}
                      selected={scoring[c.key] ?? formatValue(sport, scoring, c.key)}
                      onSelect={v => patchScoring({[c.key]: v})}
                    />
                  ))}
                  <FormatControl
                    label="Match length"
                    options={[1, 2, 3, 4].map(n => ({value: n, label: `Best of ${n * 2 - 1}`}))}
                    selected={lengthValue}
                    onSelect={v => patchScoring({[lengthKey]: v})}
                  />
                </SettingsGroup>

                <SettingsGroup caption="Picture">
                  {/* The words Landscape/Portrait moved out of the segments and
                      into the note, where they were always more useful — the
                      RATIOS are what the cells need to say, and three one-word
                      cells fit beside the label on the narrowest phone. */}
                  <ControlRow
                    label="Orientation"
                    note={
                      formatMode === 'auto'
                        ? `Following your grip — ` +
                          `${ORIENTATION_META[orientation].label.toLowerCase()} ` +
                          `${ORIENTATION_META[orientation].ratio} right now. Works ` +
                          `with the rotation lock on.`
                        : orientation === ORIENTATION.LANDSCAPE
                        ? 'Hold the phone sideways when you go live.'
                        : ORIENTATION_META[ORIENTATION.PORTRAIT].blurb
                    }>
                    <Segmented
                      options={[
                        {value: 'auto', label: 'Auto'},
                        ...[ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT].map(o => ({
                          value: o,
                          label: ORIENTATION_META[o].ratio,
                        })),
                      ]}
                      selected={formatMode}
                      onSelect={pickOrientation}
                    />
                  </ControlRow>
                  <ControlRow label="Resolution">
                    <Segmented
                      options={RESOLUTION_OPTIONS.map(r => ({value: r.label, label: r.label}))}
                      selected={resLabel}
                      onSelect={pickResolution}
                    />
                  </ControlRow>
                  <ControlRow label="Frame rate">
                    <Segmented
                      options={FPS_OPTIONS.map(f => ({value: f.value, label: f.label}))}
                      selected={fps}
                      onSelect={pickFps}
                    />
                  </ControlRow>
                </SettingsGroup>

                <SettingsGroup caption="Encoding">
                  <ControlRow label="Bitrate">
                    <Stepper
                      options={BITRATE_OPTIONS.map(b => ({value: b.value, label: b.label}))}
                      selected={bitrate}
                      onSelect={pickBitrate}
                      accessibilityLabel="Bitrate"
                    />
                  </ControlRow>
                  <ControlRow
                    label="Rate control"
                    note={QUALITY_OPTIONS.find(q => q.value === adaptive)?.sublabel}>
                    <Segmented
                      options={QUALITY_OPTIONS.map(q => ({value: q.value, label: q.label}))}
                      selected={adaptive}
                      onSelect={pickAdaptive}
                    />
                  </ControlRow>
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
              </ScrollView>
            </View>
            )}
          </View>
        </Animated.ScrollView>
      ) : null}

      {/* Page dots. The only thing on screen that says the side panes exist, so
          they sit above the shot rather than tucked under the controls, and each
          is a target in its own right — a swipe is a shortcut, never the only
          way through.

          GONE IN EDIT MODE, with the pages themselves: they would advertise a
          move the pager will not make, and they are the last piece of chrome
          left over the shot a graphic is being judged against. */}
      {pageW > 0 && !editing ? (
        <View style={[styles.dots, {top: insets.top + 14}]} pointerEvents="box-none">
          {Array.from({length: PAGE_COUNT}, (_, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => goToPage(i)}
              hitSlop={{top: 10, bottom: 10, left: 6, right: 6}}
              accessibilityRole="button"
              accessibilityState={{selected: page === i}}
              accessibilityLabel={PAGE_LABEL[i]}>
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
/** `beforeCard` renders between the caption and the card — for content that
 *  belongs to the group but not on its surface (the sport rail: it GENERATES
 *  the rows below it, so it should not read as their peer). */
function SettingsGroup({caption, beforeCard, children}) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <>
      <Text style={styles.groupCaption}>{caption}</Text>
      {beforeCard ?? null}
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

/** One setting on one line: label left, control right, optional note under the
 *  row. Deliberately NOT pressable (unlike SettingsRow) — the control is the
 *  target, and a row that also answers taps puts two answers under one finger. */
function ControlRow({label, note, children}) {
  return (
    <View>
      <View style={styles.controlRow}>
        <Text style={styles.controlRowLabel} numberOfLines={1}>
          {label}
        </Text>
        {children}
      </View>
      {note ? <Text style={styles.controlNote}>{note}</Text> : null}
    </View>
  );
}

/** Content-hugging segmented tray for 2–4 exclusive options. Radio semantics —
 *  these are choices from a set, not tabs. The 30pt cells are under the 44pt
 *  target floor; the vertical hitSlop is what makes up the difference, so it
 *  must not be dropped without growing the cells. */
function Segmented({options, selected, onSelect}) {
  return (
    <View style={styles.segmentBarHug} accessibilityRole="radiogroup">
      {options.map(o => {
        const on = o.value === selected;
        return (
          <TouchableOpacity
            key={String(o.value)}
            onPress={() => onSelect(o.value)}
            activeOpacity={0.85}
            hitSlop={{top: 7, bottom: 7}}
            accessibilityRole="radio"
            accessibilityState={{selected: on}}
            accessibilityLabel={o.label}
            style={[styles.segmentBtnHug, on && styles.segmentBtnHugOn]}>
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** [−  value  +] for ordered sets whose labels cannot all be shown at once.
 *
 *  Steps over the OPTION ARRAY INDEX, never arithmetic — scoring option sets
 *  are data (a literal 6 in scoring code is a bug, per CLAUDE.md), so stepping
 *  the index is the only way to be unable to land on an illegal value, and a
 *  new sport's set flows through with no edit here. Long-press jumps to that
 *  end of the range. The 32pt buttons carry hitSlop up to 44pt — keep both.
 */
function Stepper({options, selected, onSelect, accessibilityLabel}) {
  const index = Math.max(0, options.findIndex(o => o.value === selected));
  const current = options[index];
  const step = d => {
    const next = options[index + d];
    if (next) onSelect(next.value);
  };
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{text: current?.label ?? ''}}
      accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
      onAccessibilityAction={e =>
        step(e.nativeEvent.actionName === 'increment' ? 1 : -1)
      }>
      <TouchableOpacity
        onPress={() => step(-1)}
        onLongPress={() => onSelect(options[0].value)}
        disabled={index === 0}
        activeOpacity={0.7}
        hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}
        style={[styles.stepBtn, index === 0 && styles.stepBtnDim]}>
        <Text style={styles.stepBtnText}>−</Text>
      </TouchableOpacity>
      <Text style={styles.stepValue} numberOfLines={1}>
        {current?.label ?? ''}
      </Text>
      <TouchableOpacity
        onPress={() => step(1)}
        onLongPress={() => onSelect(options[options.length - 1].value)}
        disabled={index === options.length - 1}
        activeOpacity={0.7}
        hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}
        style={[styles.stepBtn, index === options.length - 1 && styles.stepBtnDim]}>
        <Text style={styles.stepBtnText}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

/** Which inline control fits an option set. Segmented keeps the whole domain
 *  visible, which matters most for sets nobody could guess (padel's 4/6/8/9) —
 *  so it wins whenever the labels fit on a row: any 2–3 options, or 4 short
 *  ones. Longer sets and long labels ("Best of 5", "2.5 Mbps") get the
 *  stepper. Judged against the narrowest supported width, not the average. */
function fitsSegmented(options) {
  if (options.length <= 3) return true;
  if (options.length === 4) return options.every(o => String(o.label).length <= 2);
  return false;
}

/** A format control row: segmented when the domain fits, stepper when not. */
function FormatControl({label, note, options, selected, onSelect}) {
  return (
    <ControlRow label={label} note={note}>
      {fitsSegmented(options) ? (
        <Segmented options={options} selected={selected} onSelect={onSelect} />
      ) : (
        <Stepper
          options={options}
          selected={selected}
          onSelect={onSelect}
          accessibilityLabel={label}
        />
      )}
    </ControlRow>
  );
}

/** The sport, as five glyph tiles in ONE non-scrolling row.
 *
 *  Deliberately not a horizontal ScrollView: this pane lives inside a
 *  horizontal paged ScrollView, and this file is already scarred by that fight
 *  (the gesture surface lives inside the pane so the pager owns horizontal
 *  drags; `holdPager` exists because the overlay editor lost the same battle).
 *  Equal-flex tiles always fit, so there is nothing to scroll and nothing for
 *  the pager to steal. No visible "Sport" label — the tiles name themselves,
 *  and the group caption sits directly above. */
function SportRail({sports, selected, onSelect}) {
  return (
    <View style={styles.sportRail} accessibilityRole="radiogroup" accessibilityLabel="Sport">
      {sports.map(sp => {
        const on = sp.id === selected;
        return (
          <TouchableOpacity
            key={sp.id}
            onPress={() => onSelect(sp.id)}
            activeOpacity={0.85}
            accessibilityRole="radio"
            accessibilityState={{selected: on}}
            accessibilityLabel={sp.label}
            style={[styles.sportTile, on && styles.sportTileOn]}>
            <SportGlyph sport={sp.id} size={22} color={on ? '#4DABF7' : '#8A97A5'} />
            <Text
              style={[styles.sportTileLabel, on && styles.sportTileLabelOn]}
              numberOfLines={2}>
              {sp.label}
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
