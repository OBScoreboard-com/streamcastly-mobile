import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  InteractionManager,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Keyboard,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import Reanimated, {
  Easing as ReEasing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {BlurView} from '@react-native-community/blur';
import {
  BottomSheetModal,
  BottomSheetBackdrop,
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TAB_BAR_SPACE, DEST_STRIP_HEIGHT} from '../../navigation/tabBarLayout';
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
import {useTabBarDest} from '../../navigation/TabBarDestContext';
import {SPORTS, getSport, formatControls, formatValue, matchLengthKey, scoringOverrides} from './scoring';
import useMatchScore from './scoring/useMatchScore';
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
import {PlatformGlyph} from './platformIcons';
import {listReadyDestinations, beginIngest} from './destination';
import {prewarmYouTube, listUpcomingBroadcasts, connectYouTube} from './youtubeLive';
import {connectTwitch} from './twitchLive';
import {saveStreamKey} from '../../utils/secureStorage';
import {saveCustomRtmp} from './customRtmp';
import StreamConfigSheet from './StreamConfigSheet';
import MediaPickerSheet from '../media/MediaPickerSheet';
import {getPlaceholderCrest} from '../../assets/placeholder-crests';
import {launchImageLibrary} from 'react-native-image-picker';
import {
  SEVERITY,
  worst,
  checkNetwork,
  checkAudio,
  checkBattery,
  checkThermal,
  readDeviceStatus,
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
  FlashlightIcon,
  SignalIcon,
  MicIcon,
  BatteryIcon,
  ThermometerIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  EditIcon,
  PlusIcon,
  MinusIcon,
  UndoIcon,
  RedoIcon,
  dialog,
} from '../../components/ui';
import styles from './GoLiveScreen.styles';

// GO LIVE — the app's master screen and its launch tab.
//
// Everything needed to start a broadcast is decided here, over a live camera
// preview. The camera is first; the first decision is WHICH GAME. Until that
// tap, the scoring remote and the destination strip stay off — they only make
// sense once a sport is on the board. After the pick, destination and scoring
// appear together, still one tap each rather than a wizard.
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

/**
 * Operator scoring on the Camera tab. Frosted with the bottom panel so the
 * shot still reads through it, and never mounted on OverlayStackCanvas — the
 * burned PNG cannot pick these buttons up. Live scoring starts fresh at 0–0
 * on StreamScreen; this is a rehearsal of the board against the shot.
 */
const SCORE_SLIDE = {
  duration: 420,
  easing: ReEasing.bezier(0.22, 1, 0.36, 1),
};

// Button fills sit a step darker than the serve accents — same hue, less
// neon — so a pair of 48pt keys does not light the bottom of the shot.
const TEAM_BTN = {A: '#1A5A94', B: '#1A6B42'};
const TEAM_ACCENT = {A: '#4DABF7', B: '#22C55E'};

function PreviewScoreBar({
  teamA,
  teamB,
  logoA,
  logoB,
  sport,
  display,
  score,
  isRally,
  onAward,
  onMinus,
  canRemove,
  onChangeName,
  onPickCrest,
  onNameFocusChange,
  onUndo,
  canUndo,
  onRedo,
  canRedo,
}) {
  const [hidden, setHidden] = useState(false);
  const progress = useSharedValue(1);
  const openH = useSharedValue(0);

  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    progress.value = withTiming(next ? 0 : 1, SCORE_SLIDE);
  };

  const clipStyle = useAnimatedStyle(() => {
    const h = openH.value;
    const p = progress.value;
    if (h <= 0) return {overflow: 'hidden'};
    return {
      height: h * p,
      overflow: 'hidden',
      opacity: interpolate(p, [0, 0.4, 1], [0, 1, 1]),
    };
  });

  const innerStyle = useAnimatedStyle(() => ({
    transform: [{translateY: interpolate(progress.value, [0, 1], [-18, 0])}],
  }));

  return (
    <View
      style={styles.scoreBar}
      accessibilityRole="toolbar"
      accessibilityLabel="Match score controls. These stay on this screen and are not part of the broadcast.">
      <View style={styles.scoreToolbar}>
        <TouchableOpacity
          onPress={onUndo}
          disabled={!canUndo}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Undo last point"
          style={[styles.scoreToolBtn, !canUndo && styles.scoreToolBtnOff]}>
          <UndoIcon size={16} color={canUndo ? '#F5F8FB' : '#8A97A5'} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onRedo}
          disabled={!canRedo}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Redo last point"
          style={[styles.scoreToolBtn, !canRedo && styles.scoreToolBtnOff]}>
          <RedoIcon size={16} color={canRedo ? '#F5F8FB' : '#8A97A5'} />
        </TouchableOpacity>
        <View style={styles.scoreToolbarGrow} />
        <TouchableOpacity
          onPress={toggle}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={hidden ? 'Show score controls' : 'Hide score controls'}
          style={styles.scoreToolBtn}>
          {hidden ? (
            <ChevronDownIcon size={16} color="#F5F8FB" />
          ) : (
            <ChevronUpIcon size={16} color="#F5F8FB" />
          )}
        </TouchableOpacity>
      </View>
      <Reanimated.View
        style={clipStyle}
        pointerEvents={hidden ? 'none' : 'auto'}>
        <Reanimated.View
          style={innerStyle}
          onLayout={e => {
            const h = e.nativeEvent.layout.height;
            if (h > 8) openH.value = h;
          }}>
          <View style={styles.scoreTeams}>
            <PreviewScoreSide
              name={teamA}
              fallback="TEAM A"
              crest={logoA}
              placeholderCrest={getPlaceholderCrest(sport, 0)}
              point={display.pointsA}
              meta={
                isRally
                  ? `Games ${score.setsA}`
                  : `G ${score.gamesA} · S ${score.setsA}`
              }
              accent={TEAM_ACCENT.A}
              btnFill={TEAM_BTN.A}
              serving={score.servingTeam === 'A'}
              disabled={!!score.matchOver}
              onPlus={() => onAward('A')}
              onMinus={() => onMinus('A')}
              minusDisabled={!canRemove.A}
              onChangeName={v => onChangeName('A', v)}
              onPickCrest={() => onPickCrest('A')}
              onNameFocusChange={onNameFocusChange}
            />
            <PreviewScoreSide
              name={teamB}
              fallback="TEAM B"
              crest={logoB}
              placeholderCrest={getPlaceholderCrest(sport, 1)}
              point={display.pointsB}
              meta={
                isRally
                  ? `Games ${score.setsB}`
                  : `G ${score.gamesB} · S ${score.setsB}`
              }
              accent={TEAM_ACCENT.B}
              btnFill={TEAM_BTN.B}
              serving={score.servingTeam === 'B'}
              disabled={!!score.matchOver}
              onPlus={() => onAward('B')}
              onMinus={() => onMinus('B')}
              minusDisabled={!canRemove.B}
              onChangeName={v => onChangeName('B', v)}
              onPickCrest={() => onPickCrest('B')}
              onNameFocusChange={onNameFocusChange}
            />
          </View>
        </Reanimated.View>
      </Reanimated.View>
    </View>
  );
}

function PreviewScoreSide({
  name,
  fallback,
  crest,
  placeholderCrest,
  point,
  meta,
  accent,
  btnFill,
  serving,
  disabled,
  onPlus,
  onMinus,
  minusDisabled,
  onChangeName,
  onPickCrest,
  onNameFocusChange,
}) {
  const [renaming, setRenaming] = useState(false);
  const crestUri = crest || placeholderCrest;

  const finishRename = () => {
    const next = String(name || '').trim() || fallback;
    if (next !== name) onChangeName(next);
    setRenaming(false);
    onNameFocusChange?.(false);
  };

  return (
    <View style={[styles.scoreSide, serving && {borderColor: accent}]}>
      <View style={styles.scoreIdentity}>
        <TouchableOpacity
          onPress={onPickCrest}
          activeOpacity={0.8}
          hitSlop={{top: 4, bottom: 4, left: 4, right: 4}}
          accessibilityRole="button"
          accessibilityLabel={`Change ${name} crest`}
          style={styles.scoreCrest}>
          {crestUri ? (
            <Image source={{uri: crestUri}} resizeMode="cover" style={styles.scoreCrestImg} />
          ) : (
            <Text style={styles.scoreCrestInitial}>
              {(name || fallback).charAt(0)}
            </Text>
          )}
        </TouchableOpacity>
        <View style={styles.scoreIdentityText}>
          <View style={styles.scoreNameRow}>
            {renaming ? (
              <TextInput
                value={name}
                onChangeText={onChangeName}
                onFocus={() => onNameFocusChange?.(true)}
                onBlur={finishRename}
                onSubmitEditing={finishRename}
                autoFocus
                selectTextOnFocus
                returnKeyType="done"
                maxLength={18}
                underlineColorAndroid="transparent"
                placeholder={fallback}
                placeholderTextColor="#8A97A5"
                style={styles.scoreNameInput}
                accessibilityLabel={`${fallback} name`}
              />
            ) : (
              <Text style={styles.scoreName} numberOfLines={1}>
                {name}
              </Text>
            )}
            <TouchableOpacity
              onPress={() => (renaming ? finishRename() : setRenaming(true))}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={renaming ? `Save ${fallback} name` : `Edit ${name}`}
              style={styles.scoreEditBtn}>
              {renaming ? (
                <CheckIcon size={12} color="#4DABF7" strokeWidth={2.6} />
              ) : (
                <EditIcon size={12} color="#8A97A5" strokeWidth={2.2} />
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.scoreMeta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <Text style={styles.scorePoint} numberOfLines={1}>
          {String(point ?? 0)}
        </Text>
      </View>
      <View style={styles.scoreBtns}>
        <TouchableOpacity
          onPress={onMinus}
          disabled={minusDisabled}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`Remove last point from ${name}`}
          style={[styles.scoreBtn, {backgroundColor: btnFill}, minusDisabled && styles.scoreBtnOff]}>
          <MinusIcon size={22} color="#FFFFFF" strokeWidth={2.6} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onPlus}
          disabled={disabled}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`Add point to ${name}`}
          style={[styles.scoreBtn, {backgroundColor: btnFill}, disabled && styles.scoreBtnOff]}>
          <PlusIcon size={22} color="#FFFFFF" strokeWidth={2.6} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

/**
 * Swipe coach mark on the viewfinder: a quiet pill pointing at the overlays
 * pane (left of LIVE). Lives inside the LIVE pane so it travels with the peek
 * rather than covering the tiles the peek is there to show. Never interactive
 * — a tap through it is tap-to-focus, the same as the rest of the shot.
 */
function OverlaySwipeHint({opacity, nudge}) {
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.swipeHint, {opacity}]}>
      <Animated.View style={{transform: [{translateX: nudge}]}}>
        <ChevronLeftIcon size={16} color="#F5F8FB" strokeWidth={2.4} />
      </Animated.View>
      <View>
        <Text style={styles.swipeHintKicker}>Swipe left</Text>
        <Text style={styles.swipeHintText}>Overlays</Text>
      </View>
    </Animated.View>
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

// Swipe coach mark: peek the overlays pane, hold, return. Settle is long
// enough that the camera is the first thing seen, not the hint; hold is a few
// seconds of "this page exists", then it gets out of the way. Plays each time
// the Camera tab is focused — once per visit, not in a loop on the shot.
const SWIPE_HINT_SETTLE_MS = 700;
const SWIPE_HINT_PEEK_MS = 520;
const SWIPE_HINT_HOLD_MS = 2400;
const SWIPE_HINT_RETURN_MS = 480;
const SWIPE_HINT_PEEK = pageW => Math.round(Math.min(pageW * 0.3, 128));

export default function GoLiveScreen({navigation}) {
  const insets = useSafeAreaInsets();
  const {setDestOffer} = useTabBarDest();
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

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraDenied, setCameraDenied] = useState(false);
  const [permsGranted, setPermsGranted] = useState(true);
  const [sport, setSport] = useState('padel');
  // Restored last-used sport is a seed, not a choice. The remote and dest
  // strip wait for an explicit tap this session so opening the app is always
  // "pick the game", not last Saturday's padel remote over today's tennis.
  const [sportChosen, setSportChosen] = useState(false);
  // Format MODE: 'auto' (PRISM-style — the broadcast matches how the phone is
  // physically held at go-live) or an explicit orientation override.
  const [formatMode, setFormatMode] = useState('auto');
  const [destinations, setDestinations] = useState(undefined); // undefined = still checking
  const [destination, setDestination] = useState(null);
  const [connectingId, setConnectingId] = useState(null);
  const [configPlatform, setConfigPlatform] = useState(null);
  const [configOpen, setConfigOpen] = useState(false);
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
  const {setStack: setOverlayStack, addOverlay} = overlayStore;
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
  // `panelH` is measured rather than assumed: the panel grows when the PRO
  // strip opens, and when edit mode docks the inspector.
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
  // Lift the docked inspector above the keyboard so text fields stay reachable
  // without covering the graphic being edited. The tab bar is behind the
  // keyboard in that window, so padding uses keyboard height instead.
  const [keyboardH, setKeyboardH] = useState(0);
  const [nameFocused, setNameFocused] = useState(false);
  useEffect(() => {
    if (!editing && !nameFocused) {
      setKeyboardH(0);
      return undefined;
    }
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(show, e => setKeyboardH(e.endCoordinates.height));
    const b = Keyboard.addListener(hide, () => setKeyboardH(0));
    return () => {
      a.remove();
      b.remove();
    };
  }, [editing, nameFocused]);
  // Nothing to edit once the last graphic is removed (the picker is a swipe
  // away and the stack is filtered when the sport changes), and a mode with no
  // subject is a panel of spent buttons.
  useEffect(() => {
    if (!pickedOverlays.length) setEditing(false);
  }, [pickedOverlays.length]);
  useEffect(() => {
    if (placing && !pickedOverlays.some(o => o.instanceId === placing)) {
      setPlacing(pickedOverlays.length === 1 ? pickedOverlays[0].instanceId : null);
    }
  }, [pickedOverlays, placing]);
  const endEditing = useCallback(() => {
    setEditing(false);
    setPlacing(null);
  }, []);
  // AND IT ENDS WITH THE PANE. Edit mode is a mode of the VIEWFINDER — it hands
  // that pane's panel to a graphic — so it has no meaning anywhere else, and
  // leaving it on was its own bug: pick a board on the Overlays pane, swipe
  // back, and the middle pane opened on the layer inspector instead of on
  // READY. The mode outlived the visit that started it. A state the operator
  // set while looking at one screen should not be waiting for them on another.
  //
  // Adding an overlay is the exception that arrives already editing: the tap
  // said "put this on the shot", so the next screen is the placement pass for
  // THAT instance, not a frozen viewfinder with an EDIT button still to find.
  // The page is set to LIVE in the same update as `editing`, so this effect
  // sees LIVE and leaves the mode on. Swiping away still clears it.
  useEffect(() => {
    if (page !== PAGE_LIVE) endEditing();
  }, [page, endEditing]);
  // Entering the mode with exactly ONE graphic in the stack opens with it
  // already selected: there is only one thing the mode could be about, and a
  // panel of spent buttons asking the operator to tap the board they just came
  // here for is a step that exists only because the code did not look. With
  // several, the choice is real and the hint asks for it — unless the caller
  // already knows which instance (an add from the library), in which case that
  // one is selected regardless of how many are already on the stack.
  const beginEditing = useCallback((instanceId) => {
    setEditing(true);
    setNameFocused(false);
    // The PRO strip is manual CAMERA control and it lives in the panel edit
    // mode takes over. Closed rather than hidden: its own button goes with the
    // rail, so a strip left open would be a tier of controls in the panel with
    // nothing on screen able to dismiss it.
    setProOpen(false);
    setPlacing(p =>
      instanceId
        || p
        || (pickedOverlays.length === 1 ? pickedOverlays[0].instanceId : null),
    );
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

  // The overlay catalog is a wall of SVG parses. It must not mount on the
  // camera tab — that is a live feed the phone is already capturing — and it
  // stays mounted once visited so returning to it does not re-parse. Armed on
  // the first move toward Overlays (offset left of LIVE), not on settle, so
  // the pane is not empty while the finger is still on it.
  const overlaysArmedRef = useRef(false);
  const [overlaysArmed, setOverlaysArmed] = useState(false);
  const armOverlays = useCallback(() => {
    if (overlaysArmedRef.current) return;
    overlaysArmedRef.current = true;
    setOverlaysArmed(true);
  }, []);

  // ── "Swipe to overlays" coach mark ──────────────────────────────────────
  //
  // The overlays pane sits to the LEFT of the viewfinder, and a new operator
  // has no reason to know a horizontal pager is even here — the Overlays
  // button is a 38pt glyph and a swipe is invisible until you do it. So each
  // time the camera comes up, the pager itself peeks that pane a little way
  // on, holds with a curved arrow, and returns.
  //
  // ONCE PER FOCUS, not in a loop: a swipe across to Overlays and back must
  // not play it again on the same visit, and leaving the tab resets it so
  // the next time they open Camera they get the reminder.
  //
  // PAGING HAS TO COME OFF for the hold. A paged ScrollView given a
  // non-page offset snaps to the nearest page the moment the animation
  // ends, which would make the peek bounce back before anyone read it.
  // User input re-enables paging immediately (setNativeProps, so it lands
  // on the same gesture that took over) and the snap is theirs again.
  //
  // THE CATALOG STAYS CHROME-ONLY. Peeking arms OverlayPicker so a column
  // of tiles is what peeks, but `ready` stays false while the pager is
  // moving, so this does not pay the SVG parse the camera tab is built
  // not to pay.
  const swipeHintOpacity = useRef(new Animated.Value(0)).current;
  const swipeHintNudge = useRef(new Animated.Value(0)).current;
  const [swipeHint, setSwipeHint] = useState(false);
  const [pagerPaging, setPagerPaging] = useState(true);
  const hintingRef = useRef(false);
  const swipeHintGen = useRef(0);
  const swipeHintPlayedThisFocusRef = useRef(false);
  const pageRef = useRef(page);
  pageRef.current = page;
  const pageWRef = useRef(pageW);
  pageWRef.current = pageW;

  const finishSwipeHint = useCallback(
    mode => {
      swipeHintGen.current += 1;
      const wasHinting = hintingRef.current;
      hintingRef.current = false;
      if (mode === 'interact') swipeHintPlayedThisFocusRef.current = true;
      if (!wasHinting) return;
      setSwipeHint(false);
      swipeHintOpacity.setValue(0);
      swipeHintNudge.stopAnimation();
      swipeHintNudge.setValue(0);
      setPagerPaging(true);
      pagerRef.current?.setNativeProps({pagingEnabled: true});
      if (mode === 'abort') {
        const w = pageWRef.current;
        if (w) {
          pagerRef.current?.scrollTo({x: PAGE_LIVE * w, animated: false});
          scrollX.setValue(PAGE_LIVE * w);
        }
        setPagerMoving(false);
      }
    },
    [scrollX, swipeHintNudge, swipeHintOpacity],
  );

  const goToPage = useCallback(
    (i, animated = true) => {
      if (!pageW) return;
      finishSwipeHint('interact');
      if (i === PAGE_OVERLAYS) armOverlays();
      setPage(i);
      pagerRef.current?.scrollTo({x: i * pageW, animated});
      if (animated) {
        setPagerMoving(true);
      } else {
        scrollX.setValue(i * pageW);
        setPagerMoving(false);
      }
    },
    [pageW, armOverlays, scrollX, finishSwipeHint],
  );

  // Toggling pagingEnabled can reset contentOffset. Snap to LIVE before paint,
  // then start the peek, so a reset never flashes the overlays page.
  useLayoutEffect(() => {
    if (pagerPaging || !hintingRef.current) return undefined;
    const w = pageWRef.current;
    if (!w) return undefined;
    const liveX = PAGE_LIVE * w;
    pagerRef.current?.scrollTo({x: liveX, animated: false});
    const id = requestAnimationFrame(() => {
      if (!hintingRef.current) return;
      pagerRef.current?.scrollTo({x: liveX - SWIPE_HINT_PEEK(w), animated: true});
    });
    return () => cancelAnimationFrame(id);
  }, [pagerPaging]);

  useEffect(() => {
    if (!isFocused) swipeHintPlayedThisFocusRef.current = false;
  }, [isFocused]);

  useEffect(() => {
    if (!isFocused || !positioned || !panesReady || !cameraReady || !pageW) return undefined;
    if (editing || page !== PAGE_LIVE || cameraDenied || holdNotice) return undefined;
    if (swipeHintPlayedThisFocusRef.current) return undefined;

    let cancelled = false;
    const gen = ++swipeHintGen.current;
    const timers = [];
    const wait = ms =>
      new Promise(resolve => {
        timers.push(setTimeout(resolve, ms));
      });

    (async () => {
      await wait(SWIPE_HINT_SETTLE_MS);
      if (cancelled || gen !== swipeHintGen.current) return;

      // Mount the picker before the peek so a column of tiles is what slides
      // on, not an empty pane. Chrome only — see the note above.
      armOverlays();
      await wait(120);
      if (cancelled || gen !== swipeHintGen.current) return;

      const liveX = PAGE_LIVE * pageW;
      hintingRef.current = true;
      swipeHintPlayedThisFocusRef.current = true;
      setPagerPaging(false);
      pagerRef.current?.setNativeProps({pagingEnabled: false});
      setPagerMoving(true);
      setSwipeHint(true);
      Animated.timing(swipeHintOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
        isInteraction: false,
      }).start();

      await wait(SWIPE_HINT_PEEK_MS);
      if (cancelled || gen !== swipeHintGen.current) return;
      await wait(SWIPE_HINT_HOLD_MS);
      if (cancelled || gen !== swipeHintGen.current) return;

      pagerRef.current?.scrollTo({x: liveX, animated: true});
      Animated.timing(swipeHintOpacity, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
        isInteraction: false,
      }).start();
      await wait(SWIPE_HINT_RETURN_MS);
      if (cancelled || gen !== swipeHintGen.current) return;

      hintingRef.current = false;
      setSwipeHint(false);
      setPagerPaging(true);
      pagerRef.current?.setNativeProps({pagingEnabled: true});
      setPagerMoving(false);
    })();

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      if (hintingRef.current && pageRef.current === PAGE_LIVE) {
        finishSwipeHint('abort');
      } else if (hintingRef.current) {
        finishSwipeHint('interact');
      } else {
        swipeHintGen.current += 1;
      }
    };
  }, [
    isFocused,
    positioned,
    panesReady,
    cameraReady,
    pageW,
    editing,
    page,
    cameraDenied,
    holdNotice,
    armOverlays,
    finishSwipeHint,
    swipeHintOpacity,
  ]);

  useEffect(() => {
    if (!swipeHint) return undefined;
    swipeHintNudge.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swipeHintNudge, {
          toValue: -10,
          duration: 650,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(swipeHintNudge, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [swipeHint, swipeHintNudge]);

  // Tap-to-add on the library is "put this on the shot", so it turns the page
  // AND opens placement on the instance that was just created. Instant, not a
  // swipe: edit mode locks the pager, and an in-flight page animation would
  // lose to that. Remove stays on the grid — that tap is taking something
  // off, not placing it.
  const handleAddOverlay = useCallback(
    catalogId => {
      const instanceId = addOverlay(catalogId);
      if (!instanceId) return;
      beginEditing(instanceId);
      goToPage(PAGE_LIVE, false);
    },
    [addOverlay, beginEditing, goToPage],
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
  const [teamA, setTeamA] = useState('TEAM A');
  const [teamB, setTeamB] = useState('TEAM B');
  const [logoA, setLogoA] = useState(null);
  const [logoB, setLogoB] = useState(null);
  const [crestPicker, setCrestPicker] = useState(null);
  const gameControls = useMemo(() => formatControls(sport), [sport]);
  const lengthKey = matchLengthKey(sport);
  const lengthValue = scoring[lengthKey] ?? formatValue(sport, scoring, lengthKey) ?? 2;
  const patchScoring = useCallback(p => setScoring(prev => ({...prev, ...p})), []);

  // Preview scoring on the Camera tab. The buttons sit in the frosted panel
  // above the tabs — operator chrome, never captured, never burned into the
  // stream. Tapping them updates the overlay on the viewfinder so the board
  // on screen matches the control the operator just pressed. The live screen
  // starts its own match at 0–0; this is a rehearsal, not the broadcast.
  const scoreOverrides = useMemo(
    () => scoringOverrides({scoringConfig: Object.keys(scoring).length ? scoring : null}, sport),
    [sport, scoring],
  );
  const sportMeta = getSport(sport);
  const isRally = sportMeta.currentField === 'points';
  const {
    state: previewScore,
    display: previewDisplay,
    board: previewBoard,
    awardPoint,
    removeLastPointFor,
    canRemovePoint,
    undo: undoPreviewScore,
    redo: redoPreviewScore,
    canUndo: canUndoPreview,
    canRedo: canRedoPreview,
    reset: resetPreviewScore,
  } = useMatchScore({sport, ...scoreOverrides});
  useEffect(() => {
    resetPreviewScore();
  }, [sport, scoreOverrides, resetPreviewScore]);

  const overlayPreviewContext = useMemo(
    () => ({
      sport,
      board: previewBoard,
      display: previewDisplay,
      score: previewScore,
      teamA,
      teamB,
      logoA,
      logoB,
    }),
    [sport, previewBoard, previewDisplay, previewScore, teamA, teamB, logoA, logoB],
  );

  const pickerHeader = useMemo(
    () => (
      <View style={styles.pickerHead}>
        <Text style={styles.paneTitle}>Overlays</Text>
        <Text style={styles.paneSub}>Tap to add. Tap again to remove.</Text>
      </View>
    ),
    [],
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
  // Dest logos live IN the tab bar. Offer them only AFTER the game is picked
  // and only on the live viewfinder once we know nothing is connected —
  // showing them then collapsing after the dest check would flash a strip on
  // every visit that already has one.
  const destStripOpen =
    isFocused &&
    sportChosen &&
    !checking &&
    !configured &&
    !editing &&
    page === PAGE_LIVE;
  // Always on: game picker first, then the scoring remote (operator chrome
  // above the tabs). GO LIVE / the inspector join it when they have something
  // to say.
  const showLivePanel = true;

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
    setSportChosen(true);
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

  const applyReadyDestination = useCallback(async preferId => {
    const ready = await listReadyDestinations(preferId);
    setDestinations(ready);
    const chosen =
      (preferId && ready.find(d => d.platform.id === preferId)) || ready[0] || null;
    if (chosen) pickDestination(chosen);
    else setDestination(null);
    if (ready.some(d => d.platform.id === 'youtube')) prewarmYouTube();
  }, [pickDestination]);

  const connectPlatform = useCallback(
    async p => {
      if (connectingId) return;
      // Key/URL destinations need a form; OAuth starts the account flow here.
      if (!p.oauth) {
        setConfigPlatform(p);
        setConfigOpen(true);
        return;
      }
      setConnectingId(p.id);
      try {
        if (p.oauth === 'twitch') await connectTwitch();
        else if (p.oauth === 'youtube') await connectYouTube();
        await applyReadyDestination(p.id);
      } catch (e) {
        dialog.alert(
          `${p.label} connect failed`,
          e?.message || 'Could not connect your account.',
        );
      } finally {
        setConnectingId(null);
      }
    },
    [connectingId, applyReadyDestination],
  );

  const saveConfigDestination = useCallback(
    async draft => {
      const p = configPlatform;
      setConfigOpen(false);
      if (!p) return;
      try {
        if (p.inputMode === 'urlPlusKey') {
          await saveCustomRtmp({
            url: draft.value,
            key: draft.key,
            name: draft.name,
            user: draft.user,
            pass: draft.pass,
          });
        } else {
          const v = String(draft.value || '').trim();
          if (v) await saveStreamKey(p.id, v);
        }
        await applyReadyDestination(p.id);
      } catch (e) {
        dialog.alert('Could not save destination', e?.message || 'Try again.');
      }
    },
    [configPlatform, applyReadyDestination],
  );

  useEffect(() => {
    setDestOffer({
      visible: destStripOpen,
      connectingId,
      onPick: connectPlatform,
    });
    return () => setDestOffer({visible: false, connectingId: null, onPick: null});
  }, [destStripOpen, connectingId, connectPlatform, setDestOffer]);

  // When the live panel is gone, staged overlays still have to clear the
  // docked bar — including the dest strip when it is open.
  useEffect(() => {
    if (showLivePanel) return undefined;
    setPanelH(
      TAB_BAR_SPACE + insets.bottom + (destStripOpen ? DEST_STRIP_HEIGHT : 0),
    );
    return undefined;
  }, [showLivePanel, destStripOpen, insets.bottom]);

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
  // form. Team names and crests come from the scoring remote on this screen;
  // sponsors and the rest stay on Advanced / the hub.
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
      teamA,
      teamB,
      teamALogoUrl: logoA,
      teamBLogoUrl: logoB,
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
    [dims, targetBitrate, fps, adaptive, recordLocally, shownTitle, sport, destination, prefs, pickedOverlays, scoring, teamA, teamB, logoA, logoB],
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
        teamA,
        teamB,
        teamALogoUrl: logoA,
        teamBLogoUrl: logoB,
      },
    });
  }, [navigation, sport, dims, targetBitrate, fps, adaptive, destination, pickedOverlays, scoring, teamA, teamB, logoA, logoB]);

  // Press feedback, as a squash rather than a dim. Scale reads the same on
  // the amber destination button and the red GO LIVE.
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

  const openDestination = useCallback(() => setSheet('destination'), []);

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
          pagingEnabled={pagerPaging}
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
          onScrollBeginDrag={() => {
            finishSwipeHint('interact');
            setPagerMoving(true);
          }}
          onScroll={Animated.event([{nativeEvent: {contentOffset: {x: scrollX}}}], {
            useNativeDriver: true,
            isInteraction: false,
            listener: e => {
              if (e.nativeEvent.contentOffset.x < pageW * PAGE_LIVE - 8) armOverlays();
            },
          })}
          onMomentumScrollEnd={e => {
            // Programmatic peek also ends in a momentum event. Swallow it or
            // it would clear `pagerMoving` mid-hold and pop the side-pane blur.
            if (hintingRef.current) return;
            setPage(Math.round(e.nativeEvent.contentOffset.x / pageW));
            setPagerMoving(false);
          }}>
          {/* ── LEFT: overlays, over the live feed ──
              THE LIBRARY ITSELF, not a way to reach it. Tapping a tile adds
              it to the shot (and opens placement); tapping an added tile
              removes it. See overlays/OverlayPicker.js. */}
          <View style={[styles.pane, {width: pageW}]}>
            {!panesReady ? null : (
            <View style={[styles.paneBody, {paddingTop: insets.top + 10, paddingBottom: TAB_BAR_SPACE + insets.bottom + 10}]}>
              {overlaysArmed ? (
              <OverlayPicker
                sport={sport}
                addedIds={pickedOverlayIds}
                onAdd={handleAddOverlay}
                onRemove={overlayStore.removeByCatalogId}
                header={pickerHeader}
                ready={page === PAGE_OVERLAYS && !pagerMoving}
              />
              ) : (
                pickerHeader
              )}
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

            {swipeHint ? (
              <OverlaySwipeHint opacity={swipeHintOpacity} nudge={swipeHintNudge} />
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
                ui/FrostedPanel.js.

                Unset destinations no longer live here: the tab bar grows and
                holds the logos, but only after a game is picked. Until then
                this panel is the sport picker. After the pick it holds the
                scoring remote (and GO LIVE / the inspector) as frosted
                chrome — never burned into the stream. */}
            {showLivePanel ? (
            <FrostedPanel
              tone="dark"
              // Measured because the staged-overlay frame is fitted ABOVE it —
              // see `stagedBox`. Height grows only when the PRO strip opens or
              // edit mode docks the inspector.
              onLayout={e => setPanelH(e.nativeEvent.layout.height)}
              style={[
                styles.bottom,
                {
                  paddingBottom:
                    keyboardH > 0
                      ? keyboardH + 8
                      : TAB_BAR_SPACE +
                        Math.max(insets.bottom, 10) +
                        12 +
                        (destStripOpen ? DEST_STRIP_HEIGHT : 0),
                },
              ]}>
              {proOpen ? <CameraProStrip key={cameraGen} caps={caps} /> : null}

              {/* Compact live bar. Overlays and Settings are a swipe away (and
                  the page dots), so this strip is only WHERE it goes and the
                  trigger — a short bar so the shot and any placed graphics stay
                  visible above it.

                  Set: destination on the left, GO LIVE on the right. Edit mode
                  takes the whole panel for the inspector, same as before. */}
              {editing ? (
                <OverlayInspector
                  overlay={overlayStore}
                  selected={placing}
                  orientation={orientation}
                  fit={fitFor(placingInst)}
                  onDone={endEditing}
                  context={overlayPreviewContext}
                  docked
                />
              ) : !sportChosen ? (
                <GamePicker sports={sports} onSelect={pickSport} />
              ) : (
                <>
                  <PreviewScoreBar
                    teamA={teamA}
                    teamB={teamB}
                    logoA={logoA}
                    logoB={logoB}
                    sport={sport}
                    display={previewDisplay}
                    score={previewScore}
                    isRally={isRally}
                    onAward={awardPoint}
                    onMinus={removeLastPointFor}
                    canRemove={canRemovePoint}
                    onChangeName={(side, value) => {
                      if (side === 'A') setTeamA(value);
                      else setTeamB(value);
                    }}
                    onPickCrest={setCrestPicker}
                    onNameFocusChange={setNameFocused}
                    onUndo={undoPreviewScore}
                    canUndo={canUndoPreview}
                    onRedo={redoPreviewScore}
                    canRedo={canRedoPreview}
                  />
                  {configured ? (
                <View style={styles.liveBar}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={openDestination}
                    accessibilityRole="button"
                    accessibilityLabel={`Destination: ${destCaption}. Change`}
                    style={styles.destChip}>
                    <View style={styles.destChipGlyph}>
                      <PlatformGlyph id={destination.platform.id} size={20} />
                    </View>
                    <Text style={styles.destChipName} numberOfLines={1}>
                      {destCaption}
                    </Text>
                  </TouchableOpacity>
                  <Animated.View style={{transform: [{scale: primaryPress}]}}>
                    <TouchableOpacity
                      activeOpacity={1}
                      onPress={handleGoLive}
                      onPressIn={() => pressPrimary(true)}
                      onPressOut={() => pressPrimary(false)}
                      disabled={preparing}
                      accessibilityRole="button"
                      accessibilityLabel={`Go live on ${destName}`}
                      accessibilityState={{disabled: preparing, busy: preparing}}
                      style={[styles.primary, preparing && styles.primaryBusy]}>
                      {preparing ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryText}>GO LIVE</Text>
                      )}
                    </TouchableOpacity>
                  </Animated.View>
                </View>
                  ) : null}
                </>
              )}
            </FrostedPanel>
            ) : null}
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

      <StreamConfigSheet
        visible={configOpen}
        platform={configPlatform}
        initial={{}}
        onCancel={() => setConfigOpen(false)}
        onSave={saveConfigDestination}
      />

      <MediaPickerSheet
        visible={crestPicker !== null}
        onClose={() => setCrestPicker(null)}
        category="crest"
        title={`${crestPicker === 'B' ? teamB : teamA} crest`}
        selectedUrl={crestPicker === 'B' ? logoB : logoA}
        onSelect={item => {
          if (crestPicker === 'A') setLogoA(item.url);
          else if (crestPicker === 'B') setLogoB(item.url);
          setCrestPicker(null);
        }}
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

/** First decision on the Camera tab. Caption + sport tiles, same shape as
 *  the dest strip that appears after a pick — a quiet label over a row of
 *  named glyphs. Nothing is selected: last-used sport is a seed, not a
 *  choice, so opening the app is always "pick the game". */
function GamePicker({sports, onSelect}) {
  return (
    <View
      style={styles.gamePick}
      accessibilityRole="radiogroup"
      accessibilityLabel="What are you playing">
      <Text style={styles.gamePickLabel}>What are you playing</Text>
      <View style={styles.gamePickRail}>
        {sports.map(sp => (
          <TouchableOpacity
            key={sp.id}
            onPress={() => onSelect(sp.id)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={sp.label}
            style={styles.gamePickTile}>
            <SportGlyph sport={sp.id} size={26} color="#C5CFD9" />
            <Text style={styles.gamePickTileLabel} numberOfLines={2}>
              {sp.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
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
