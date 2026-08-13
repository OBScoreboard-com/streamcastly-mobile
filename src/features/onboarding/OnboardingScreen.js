import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useTheme} from '../../theme/ThemeContext';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg, {Circle, Defs, LinearGradient, Stop, Rect} from 'react-native-svg';
import {
  Backdrop,
  Button,
  TextField,
  Reveal,
  ColorSwatchRow,
  SectionLabel,
  BackIcon,
  CheckIcon,
  StarIcon,
  PartyPopperIcon,
  VideoIcon,
  TrophyIcon,
  ClapperboardIcon,
  SmartphoneIcon,
  RepeatIcon,
  WrenchIcon,
  TrendingUpIcon,
  ZapIcon,
  LiveIcon,
  ChevronRightIcon,
  Chip,
  ChipRow,
  dialog,
} from '../../components/ui';
import {PlatformGlyph} from '../streaming/platformIcons';
import SignupForm from '../auth/SignupForm';
import {useAuth} from '../auth/AuthContext';
import {ensureOnboardingStream} from './profile';
import {SPORT_LIST, SPORTS} from '../streaming/scoring';
import ScoringConfigEditor from '../streaming/scoring/ScoringConfigEditor';
import {useOverlayStack, OverlayStackCanvas} from '../streaming/overlays';
import {
  defaultScoringFor,
  seedStack,
  addFromLibrary,
  applySportChange,
} from './studioStack';
import StudioStep from './StudioStep';
import {PLATFORMS} from '../streaming/platforms';
import {getConnection, clearConnection} from '../streaming/connections';
import {connectYouTube} from '../streaming/youtubeLive';
import {connectTwitch, disconnectTwitch} from '../streaming/twitchLive';
import StreamConfigSheet from '../streaming/StreamConfigSheet';
import {saveCustomRtmp, loadCustomRtmp} from '../streaming/customRtmp';
import {saveStreamKey, loadStreamKey} from '../../utils/secureStorage';
import {setViewfinderPref} from '../streaming/viewfinderPrefs';
import {ORIENTATION_META} from '../streaming/orientation';
import {
  BITRATE_OPTIONS,
  RESOLUTION_OPTIONS,
  FPS_OPTIONS,
} from '../streaming/qualityOptions';
import {templatesForSport, getTemplate} from '../../components/scoreboards';
import ScoreboardPreview from '../../components/ScoreboardPreview';
import SportGlyph from './SportGlyph';
import {CourtCard, ChartCard, Confetti} from './ScoreBug';
import {
  STEPS,
  CHAPTERS,
  chapterProgress,
  QUESTIONS,
  REVIEWS,
  GOAL_STORIES,
  ROTATING_REVIEWS,
  STRUGGLE_BAD,
  FREQ_MATH,
} from './content';
import styles from './OnboardingScreen.styles';

const PROFILE_KEY = 'pref:onboardingProfile';

// Show only the last 4 chars of a saved stream key.
function maskSecret(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  return s.length <= 4 ? '••••' : `••••${s.slice(-4)}`;
}

// Steps that only make sense for a sports match — a general live stream
// (titles, lower thirds, announcements) walks straight past them, starting
// with the sport question itself.
const SPORTS_ONLY_STEPS = new Set(['q-sport', 'overlay', 'customize', 'scoring']);

// The live preview only exists once it can be real: after the user picked a
// sport and a board. Everything earlier stays content-only — no dummy boards.
const PREVIEW_STEPS = {
  customize: 'Updating live as you type',
  success: 'Ready to go live',
};

// Steps whose whole content is one headline plus a small block. Pinned under
// the top bar they left the bottom two-thirds of a large phone empty, which
// read as a half-loaded screen. A lead spacer paired with the trailing one
// each of these already renders settles the block just above centre. Question
// steps join the set automatically — they have no CTA to anchor the bottom,
// so they were the worst offenders. Long steps (board picker, signup) are
// excluded: they scroll, and the spacers would only shrink to nothing anyway.
const CENTRED_STEPS = new Set([
  'analyzing',
  'transition',
  'review1',
  'review2',
  'goal-proof',
  'news-bad',
  'news-good',
  'promise',
  'success',
  // The short setup steps: one headline + a small block each. Without the
  // lead spacer they hug the top with two-thirds of a large phone empty.
  'details',
  'destination',
  'quality',
]);

// `onCancel`: the funnel was entered from a screen the user can be returned to
// (Welcome's "Get started", Login's "Create one") rather than on first launch.
// Given one, the funnel becomes fully backable — the top-left arrow steps back
// through the answers and, on the first step, leaves the funnel — and the
// header's "Log in" action is offered on every step rather than only on the
// intro slides and the signup step.
export default function OnboardingScreen({onDone, onCancel}) {
  const canExit = !!onCancel;
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const {user} = useAuth();

  const [stepId, setStepId] = useState('intro1');
  const [dir, setDir] = useState(1);
  const historyRef = useRef([]);
  const [answers, setAnswers] = useState({
    sport: null,
    audience: null,
    experience: null,
    frequency: null,
    struggle: null,
    goal: null,
    scoreboardId: null,
    boardPicked: false,
    streamType: null,
    teamA: '',
    teamB: '',
    colorA: null,
    colorB: null,
    scoringConfig: null,
    streamName: '',
    streamDescription: '',
    streamPlatform: null,
    orientation: null,
    resolution: null,
    fps: null,
    bitrate: null,
  });
  const set = useCallback((k, v) => setAnswers(a => ({...a, [k]: v})), []);

  // The stream's overlay STACK — the same store the in-app hub uses. Hoisted
  // here (not in the studio step) because each step's subtree remounts on
  // navigation; a ref mirrors it for persist(), which must not re-render.
  const overlay = useOverlayStack({initialStack: [], staged: false});
  const overlayStackRef = useRef(overlay.stack);
  overlayStackRef.current = overlay.stack;
  // While a layer row is drag-reordered the page scroll must freeze, or the
  // gesture fights the funnel's ScrollView (same rule as the stream hub).
  const [layersDragging, setLayersDragging] = useState(false);

  // Keep the legacy scoreboardId mirror in step with the stack's board layer —
  // the signup summary and success preview read it.
  const primaryBoardId =
    overlay.stack.find(o => o.category === 'scoreboard')?.catalogId ?? null;
  useEffect(() => {
    if (primaryBoardId && primaryBoardId !== answersRef.current.scoreboardId) {
      set('scoreboardId', primaryBoardId);
    }
  }, [primaryBoardId, set]);

  // First arrival in the studio with nothing built yet (the user continued
  // past the board list without tapping) — seed the sport's default board so
  // the editor never opens on an empty stack. Common streams stay empty: a
  // clean feed the user adds titles/lower thirds to, never a scoreboard.
  useEffect(() => {
    if (
      stepId === 'studio' &&
      overlayStackRef.current.length === 0 &&
      answersRef.current.streamType !== 'common'
    ) {
      overlay.setStack(seedStack(answersRef.current.sport));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepId]);

  const step = STEPS.find(s => s.id === stepId) || STEPS[0];
  const sportLabel = answers.sport ? SPORTS[answers.sport]?.label : null;

  // "Question n of m" over the questions the user will ACTUALLY see for their
  // answers — a general live stream drops the sport question, so its quiz is
  // one shorter. Derived, never hand-numbered.
  const visibleQuestionSteps = STEPS.filter(
    s => s.q && !(answers.streamType === 'common' && SPORTS_ONLY_STEPS.has(s.id)),
  );
  const questionNumber = visibleQuestionSteps.findIndex(s => s.id === stepId) + 1;
  const questionTotal = visibleQuestionSteps.length;

  // Progress is a row of chapter segments; only the current one animates.
  // Earlier segments are simply full and later ones empty, so there is nothing
  // to interpolate across the whole bar.
  const {index: chapterIdx, fill: chapterFill} = chapterProgress(stepId);
  const segFill = useRef(new Animated.Value(chapterFill)).current;
  const lastChapter = useRef(chapterIdx);
  useEffect(() => {
    // Crossing into a new chapter restarts its segment from empty, otherwise
    // the fresh segment would animate down from the previous one's fill.
    if (lastChapter.current !== chapterIdx) {
      lastChapter.current = chapterIdx;
      segFill.setValue(0);
    }
    Animated.spring(segFill, {
      toValue: chapterFill,
      useNativeDriver: false,
      friction: 9,
      tension: 50,
    }).start();
  }, [segFill, chapterFill, chapterIdx]);

  const answersRef = useRef(answers);
  answersRef.current = answers;

  // Handoff flags (completed / signedUpInFunnel) live in their own ref, NOT
  // folded into answersRef — that one is reassigned from state on every render,
  // which would silently drop them.
  const handoffRef = useRef({});

  // MERGES into the stored profile rather than overwriting it: profile.js
  // writes its own bookkeeping there (the per-user stream ledger and the
  // one-shot handoff flag), and a later persist() must not wipe it. Handoff
  // flags are written last so they win over any matching key in `answers`.
  const persist = useCallback(async extra => {
    if (extra) handoffRef.current = {...handoffRef.current, ...extra};
    try {
      const raw = await AsyncStorage.getItem(PROFILE_KEY);
      const stored = raw ? JSON.parse(raw) : {};
      await AsyncStorage.setItem(
        PROFILE_KEY,
        JSON.stringify({
          ...stored,
          ...answersRef.current,
          overlays: overlayStackRef.current,
          ...handoffRef.current,
        }),
      );
    } catch {}
  }, []);

  const finish = useCallback(async () => {
    // `completed` is what makes the funnel's stream eligible to be created —
    // set here so the skip-signup path still gets its stream on first sign-in.
    //
    // Nothing is sold here. `signedUpInFunnel` (written at the signup step) is
    // the whole handoff: Home reads it once and walks the new account straight
    // into the stream it just built. See consumeFunnelHandoff in profile.js.
    await persist({completed: true});
    onDone();
  }, [persist, onDone]);

  // Header "Log in": this user already has an account and isn't building a
  // stream here. Keep their answers in case they come back, but don't record
  // completion — so nothing is seeded into their existing account and they land
  // on their own Home rather than being pushed into someone else's first stream.
  const exitToLogin = useCallback(async () => {
    await persist();
    onDone();
  }, [persist, onDone]);

  const userRef = useRef(user);
  userRef.current = user;
  const stepIdRef = useRef(stepId);
  stepIdRef.current = stepId;

  // Outcome of the signup step, so the success step can tell the truth instead
  // of promising a saved stream that may not exist yet.
  const [streamSaved, setStreamSaved] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');

  const go = useCallback((id, {back = false} = {}) => {
    if (id === stepIdRef.current) return;
    // Leaving a design-chapter step checkpoints the editor work — a mid-funnel
    // kill must not cost the user their stream setup.
    const leaving = STEPS.find(s => s.id === stepIdRef.current);
    if (leaving?.ch === 'design') persist();
    setDir(back ? -1 : 1);
    if (!back) historyRef.current.push(stepIdRef.current);
    setStepId(id);
  }, [persist]);

  const goRef = useRef(go);
  goRef.current = go;

  // Stable across renders so timers/animation callbacks can safely advance.
  // Mirrors the in-app creator's branch: a COMMON stream has no board pick,
  // no players and no scoring, so those steps are walked over. Back-nav needs
  // no counterpart — history only ever contains steps that were shown.
  const advance = useCallback(() => {
    const i = STEPS.findIndex(s => s.id === stepIdRef.current);
    if (i < 0 || i >= STEPS.length - 1) return;
    let j = i + 1;
    while (
      j < STEPS.length - 1 &&
      answersRef.current.streamType === 'common' &&
      SPORTS_ONLY_STEPS.has(STEPS[j].id)
    ) {
      j++;
    }
    let target = STEPS[j].id;
    if (target === 'signup' && userRef.current) target = 'promise';
    goRef.current(target);
  }, []);

  // Leaving the funnel the way it was entered. Answers are kept (persist) but
  // the run stays unfinished, so nothing is seeded — see resetFunnelRun.
  const exitFunnel = useCallback(async () => {
    await persist();
    onCancel?.();
  }, [persist, onCancel]);

  const back = useCallback(() => {
    // Skip transient steps (e.g. the auto-advancing "Building your setup…"
    // loader) — landing back on one would immediately force the user forward.
    let prev = historyRef.current.pop();
    while (prev && STEPS.find(s => s.id === prev)?.transient) {
      prev = historyRef.current.pop();
    }
    if (prev) go(prev, {back: true});
    // Backing off the FIRST step leaves the funnel — the same arrow the user
    // has been stepping back with, rather than a separate control they have to
    // find. Only when there is somewhere to go: on first launch the funnel is
    // the app's front door and the arrow is hidden there instead.
    else if (canExit) exitFunnel();
  }, [go, canExit, exitFunnel]);

  // Android's hardware back drives the same walk. Without this it dropped
  // straight out of the app from any step, since the funnel is rendered above
  // the navigator and there is no native stack under it to pop.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // A step that hides the arrow doesn't take the key either — but it still
      // swallows it, since quitting the app from the success step (the one
      // place the user's stream is being handed over) is the worst outcome.
      if (STEPS.find(s => s.id === stepIdRef.current)?.noback) return true;
      if (!historyRef.current.length && !canExit) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [back, canExit]);

  const select = useCallback(
    (q, v) => {
      set(q, v);
      setTimeout(advance, 300);
    },
    [set, advance],
  );

  // Picking the sport also locks in that sport's default board, so the real
  // scoreboard preview can appear from the very next step. Re-picking the SAME
  // sport (back-nav) must not touch the stack or scoring the user already
  // edited; an actual switch swaps the board layer, drops layers that don't
  // apply to the new sport, and resets scoring to the new engine's defaults.
  const selectSport = useCallback(
    id => {
      const changed = answersRef.current.sport !== id;
      setAnswers(a =>
        changed
          ? {
              ...a,
              sport: id,
              scoreboardId: SPORTS[id].defaultScoreboardId,
              scoringConfig: defaultScoringFor(id),
            }
          : a,
      );
      if (changed && overlayStackRef.current.length) {
        overlay.setStack(applySportChange(overlayStackRef.current, id));
      }
      setTimeout(advance, 300);
    },
    [advance, overlay],
  );

  // Account created (or signed into) from inside the funnel. This is where the
  // configured stream becomes real: the answers are persisted, then written to
  // Supabase immediately, so "your scoreboard is saved" is literally true and
  // the stream survives regardless of what the user does next. A failure here
  // is never fatal — nothing is recorded, and Home retries on first arrival.
  // `signedUp` distinguishes an account created here (which Home then walks
  // into its new stream) from a session that already existed when the funnel
  // started (which does not).
  const handleAuthed = useCallback(
    async (authUser, signedUp = true) => {
      await persist({signedUpInFunnel: signedUp, completed: true});
      const uid = authUser?.id || userRef.current?.id;
      if (uid) {
        const res = await ensureOnboardingStream(uid);
        if (res?.template) setStreamSaved(true);
      }
      advance();
    },
    [persist, advance],
  );

  // Signup succeeded but Supabase requires email confirmation, so there is no
  // session and nothing can be written yet. Mark the funnel complete and let
  // the stream be created on their first real sign-in.
  const handleNeedsConfirmation = useCallback(
    async email => {
      setPendingEmail(email);
      await persist({signedUpInFunnel: true, completed: true});
      advance();
    },
    [persist, advance],
  );

  // Destination step: the OAuth connection for the picked platform, if any,
  // plus any manually saved stream key / RTMP URL. Both live in the Keychain
  // (no app account needed), so entering them here is real — GoLive lists the
  // destination as ready on the first post-signup launch.
  const [destConn, setDestConn] = useState(null);
  const [destKey, setDestKey] = useState('');
  const [destHandle, setDestHandle] = useState('');
  const [destCustom, setDestCustom] = useState(null);
  const [destSheetOpen, setDestSheetOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  useEffect(() => {
    let alive = true;
    const pid = answers.streamPlatform;
    if (stepId !== 'destination' || !pid) return undefined;
    setDestConn(null);
    setDestKey('');
    setDestHandle('');
    getConnection(pid)
      .then(c => alive && setDestConn(c))
      .catch(() => {});
    loadStreamKey(pid)
      .then(k => alive && setDestKey(k || ''))
      .catch(() => {});
    AsyncStorage.getItem(`channel-handle:${pid}`)
      .then(h => alive && setDestHandle(h || ''))
      .catch(() => {});
    if (pid === 'custom') {
      loadCustomRtmp()
        .then(parts => alive && setDestCustom(parts))
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [stepId, answers.streamPlatform]);

  // Save the config sheet's draft to the same per-platform stores the in-app
  // setup screen and Stream Destinations use.
  const handleDestSheetSave = useCallback(async draft => {
    const pid = answersRef.current.streamPlatform;
    setDestSheetOpen(false);
    if (!pid) return;
    try {
      if (pid === 'custom') {
        await saveCustomRtmp({
          url: draft.value,
          key: draft.key,
          name: draft.name,
          user: draft.user,
          pass: draft.pass,
        });
        setDestCustom(await loadCustomRtmp());
        setDestKey(String(draft.value || '').trim());
      } else {
        const v = String(draft.value || '').trim();
        if (v) {
          await saveStreamKey(pid, v);
          setDestKey(v);
        }
        const h = String(draft.handle || '').trim();
        setDestHandle(h);
        if (h) await AsyncStorage.setItem(`channel-handle:${pid}`, h);
      }
      setViewfinderPref('platform', pid);
    } catch {}
  }, []);

  const handleDestDisconnect = useCallback(async () => {
    const pid = answersRef.current.streamPlatform;
    if (!pid) return;
    try {
      if (pid === 'twitch') await disconnectTwitch();
      else await clearConnection(pid);
    } catch {}
    setDestConn(null);
  }, []);

  const handleConnect = useCallback(async () => {
    const pid = answersRef.current.streamPlatform;
    if (!pid) return;
    setConnecting(true);
    try {
      if (pid === 'youtube') await connectYouTube();
      else if (pid === 'twitch') await connectTwitch();
      const c = await getConnection(pid);
      setDestConn(c);
      setViewfinderPref('platform', pid);
    } catch (e) {
      const msg = e?.message || '';
      // A dismissed account picker isn't an error worth alerting about.
      if (!/cancel/i.test(msg)) {
        dialog.alert('Could not connect', msg || 'Please try again.');
      }
    } finally {
      setConnecting(false);
    }
  }, []);

  const isRacket = true; // every sport in the registry scores player-vs-player
  const nameA = answers.teamA || (isRacket ? 'Player A' : 'Home');
  const nameB = answers.teamB || (isRacket ? 'Player B' : 'Away');
  // What the signup summary and success copy call the stream: the matchup for
  // sports, the stream's name for a common stream (it has no players).
  const streamDisplayName =
    answers.streamType === 'common'
      ? (answers.streamName || '').trim() || 'My first live stream'
      : `${nameA} vs ${nameB}`;
  const {width: winW} = useWindowDimensions();
  // Court card inner width: screen minus scroll padding (20+20) + card padding (18+18).
  const boardW = Math.min(400, winW - insets.left - insets.right - 76);

  const renderPreview = () => {
    if (step.wide) return null;
    if (step.chart) {
      const variants = {
        bad: {
          bars: [
            {label: 'Kick-off', value: '100%', height: 140, color: t.borderStrong},
            {label: 'No score shown', value: '45%', height: 64, color: t.danger},
          ],
          note: 'Without a visible score, casual viewers drift away mid-match.',
        },
        good: {
          bars: [
            {label: 'No scoreboard', value: '1×', height: 64, color: t.borderStrong},
            {label: 'With overlay', value: '2×', height: 140, color: t.success},
          ],
          note: 'Streamers tell us viewers stay around twice as long with a live score on screen.',
        },
        goal: {
          bars: [
            {label: 'No scoreboard', value: '1×', height: 64, color: t.borderStrong},
            {label: 'With overlay', value: '2×', height: 140, color: t.accent},
          ],
          note: 'Viewers stay around twice as long when a live score is on screen.',
        },
      };
      return (
        <Reveal delay={40} distance={12} style={styles.preview}>
          <ChartCard {...variants[step.chart]} />
        </Reveal>
      );
    }
    const caption = PREVIEW_STEPS[stepId];
    if (!caption) return null;
    // Success shows the whole broadcast look the studio built — every visible
    // layer composited, with the user's names and colours — not just the
    // scoreboard. Customize keeps the single board (that step is about it).
    if (stepId === 'success' && overlay.stack.length) {
      const successContext = {
        board: {
          columns: [{a: 6, b: 4}, {a: 3, b: 2, current: true}],
          points: {pointsA: '40', pointsB: '30'},
        },
        display: {pointsA: '40', pointsB: '30'},
        score: {gamesA: 3, gamesB: 2, setsA: 1, setsB: 0, servingTeam: 'A'},
        teamA: nameA,
        teamB: nameB,
        teamAColor: answers.colorA,
        teamBColor: answers.colorB,
        sponsors: [],
      };
      return (
        <Reveal delay={40} distance={12} style={styles.preview}>
          <CourtCard caption={caption}>
            <View style={[styles.successStage, {width: boardW, height: Math.round((boardW * 9) / 16)}]}>
              <OverlayStackCanvas
                stack={overlay.stack}
                context={successContext}
                width={boardW}
                fillParent
              />
            </View>
            <Confetti />
          </CourtCard>
        </Reveal>
      );
    }
    return (
      <Reveal delay={40} distance={12} style={styles.preview}>
        <CourtCard caption={caption}>
          <ScoreboardPreview
            scoreboardId={answers.scoreboardId}
            sport={answers.sport}
            teamA={answers.teamA}
            teamB={answers.teamB}
            teamAColor={answers.colorA}
            teamBColor={answers.colorB}
            width={boardW}
          />
          {stepId === 'success' ? <Confetti /> : null}
        </CourtCard>
      </Reveal>
    );
  };

  // Each step remounts (keyed SlideIn), so these Reveals replay per step —
  // a staggered rise: eyebrow → headline → subline → content → CTA.
  const eyebrow = (text, color) => (
    <Reveal delay={30} distance={10}>
      <Text style={[styles.eyebrow, {color: color || t.accentBright}]}>{text}</Text>
    </Reveal>
  );
  const headline = (children, extra) => (
    <Reveal delay={80} distance={14}>
      <Text style={[styles.headline, {color: t.text}, extra]}>{children}</Text>
    </Reveal>
  );
  const subline = (children, extra) => (
    <Reveal delay={140} distance={14}>
      <Text style={[styles.subline, {color: t.textMuted}, extra]}>{children}</Text>
    </Reveal>
  );
  const cta = (label, onPress, opts = {}) => (
    <Reveal delay={230} distance={10} style={styles.ctaWrap}>
      <Button
        variant={opts.green ? 'solid' : 'primary'}
        color={opts.green ? t.success : undefined}
        size="lg"
        label={label}
        onPress={onPress}
        loading={opts.loading}
        style={styles.cta}
      />
    </Reveal>
  );
  const content = (children, delay = 180) => (
    <Reveal delay={delay} distance={16}>
      {children}
    </Reveal>
  );

  const renderQuestion = key => {
    const def = QUESTIONS[key];
    const grid = def.layout === 'grid';
    return (
      <>
        {headline(def.title)}
        {def.sub ? subline(def.sub) : null}
        {content(
        <View style={grid ? styles.optGrid : styles.opts}>
          {def.options.map(o => (
            <OptionRow
              key={o.v}
              t={t}
              grid={grid}
              icon={<o.Icon size={21} color={t.accent} />}
              label={o.label}
              selected={answers[key] === o.v}
              onPress={() => select(key, o.v)}
            />
          ))}
        </View>,
        )}
        {/* Answering advances, so there is no CTA to hold the bottom — this
            pairs with the lead spacer to keep the block optically centred. */}
        <View style={styles.spacer} />
      </>
    );
  };

  const renderStep = () => {
    switch (stepId) {
      case 'intro1':
        return (
          <>
            <View style={styles.spacerTight} />
            <View style={styles.heroCenter}>
              {/* The photo carries the brand better than the logo tile it
                  replaced: the mark is IN the shot, on the wall behind a
                  creator, which says what the app is for as well as who makes
                  it. A floating app icon says only the second thing. */}
              <HeroPhoto
                t={t}
                source={require('../../assets/images/onboarding-studio.jpg')}
                accessibilityLabel="A creator streaming in a studio, under a Stream Castly sign"
              />
              {eyebrow('Welcome to Stream Castly')}
              {headline('Broadcast-quality overlays for your live streams', styles.centerText)}
              {subline(
                'Stream matches straight from your phone with the scoreboard burned into the broadcast. No design skills needed.',
                styles.centerText,
              )}
              {content(
                <View style={styles.platRow}>
                  {['youtube', 'twitch', 'tiktok'].map(id => (
                    <View
                      key={id}
                      style={[
                        styles.platChip,
                        {backgroundColor: t.elevated, borderColor: t.hairline, shadowColor: t.accent},
                      ]}>
                      <PlatformGlyph id={id} size={24} accent={t.accent} />
                    </View>
                  ))}
                  <View style={[styles.platChip, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
                    <Text style={[styles.platMore, {color: t.textSubtle}]}>RTMP</Text>
                  </View>
                </View>,
                210,
              )}
            </View>
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );

      case 'intro2':
        return (
          <>
            <View style={styles.spacerTight} />
            <View style={styles.heroCenter}>
              {/* The claim on this step is "score court-side from your phone and
                  viewers see it instantly". The photo IS that sentence — a phone
                  on a tripod at the net, the match on its screen, comments
                  running down the side. An icon of a phone only gestured at it. */}
              <HeroPhoto
                t={t}
                source={require('../../assets/images/onboarding-court.jpg')}
                accessibilityLabel="A phone on a tripod streaming a padel match, with live comments on screen"
              />
              {eyebrow('Score from anywhere')}
              {headline('Update the score with a tap', styles.centerText)}
              {subline(
                'Score court-side from your phone and viewers see it instantly — no laptop, no second app.',
                styles.centerText,
              )}
              {content(
                <View style={styles.flowRow}>
                  <FlowStep t={t} Icon={SmartphoneIcon} label="Tap point" />
                  <ChevronRightIcon size={17} color={t.textFaint} />
                  <FlowStep t={t} Icon={ZapIcon} label="Instant" />
                  <ChevronRightIcon size={17} color={t.textFaint} />
                  <FlowStep t={t} Icon={LiveIcon} label="On stream" />
                </View>,
                210,
              )}
            </View>
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );

      case 'intro3':
        return (
          <>
            <View style={styles.heroWrap}>
              <HeroBadge t={t}>
                <ZapIcon size={38} color={t.accent} strokeWidth={1.9} />
              </HeroBadge>
            </View>
            {eyebrow('Fast setup')}
            {headline('From warm-up to live in under 5 minutes')}
            <View style={styles.opts}>
              {[
                'Pick your sport & overlay design',
                'Add your players & colors',
                'Point your camera and go live',
              ].map((label, i) => (
                <View key={label} style={[styles.opt, {backgroundColor: t.surface, borderColor: t.border}]}>
                  <View style={[styles.stepNum, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
                    <Text style={[styles.stepNumText, {color: t.accent}]}>{i + 1}</Text>
                  </View>
                  <Text style={[styles.optLabel, {color: t.text}]}>{label}</Text>
                </View>
              ))}
            </View>
            <View style={styles.spacer} />
            {cta('Get started', advance)}
          </>
        );

      case 'transition':
        return (
          <>
            <FloatZone t={t} />
            {headline("Let's build your perfect scoreboard")}
            {subline('A few quick questions — takes about a minute. Your answers personalise your setup as you go.')}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );

      case 'q-type':
        return (
          <>
            {headline('What are you streaming?')}
            {content(
            <View style={styles.opts}>
              <OptionRow
                t={t}
                icon={<TrophyIcon size={21} color={t.accent} />}
                label="A sports match"
                selected={answers.streamType === 'sports'}
                onPress={() => select('streamType', 'sports')}
              />
              <OptionRow
                t={t}
                icon={<ClapperboardIcon size={21} color={t.accent} />}
                label="A general live stream"
                selected={answers.streamType === 'common'}
                onPress={() => select('streamType', 'common')}
              />
            </View>,
            )}
            <Text style={[styles.fieldHint, styles.typeHint, {color: t.textFaint}]}>
              Sports gets a live scoreboard, scoring and players. General gets
              titles, lower thirds and announcements — no scoreboard.
            </Text>
            <View style={styles.spacer} />
          </>
        );

      case 'q-sport':
        return (
          <>
            {headline('What sport do you stream?')}
            {content(
            <View style={styles.optGrid}>
              {SPORT_LIST.map(s => (
                <OptionRow
                  key={s.id}
                  t={t}
                  grid
                  icon={<SportGlyph sport={s.id} size={30} color={t.accent} />}
                  label={s.label}
                  selected={answers.sport === s.id}
                  onPress={() => selectSport(s.id)}
                />
              ))}
            </View>,
            )}
            <View style={styles.spacer} />
          </>
        );

      case 'q-audience':
        return renderQuestion('audience');
      case 'q-experience':
        return renderQuestion('experience');
      case 'q-frequency':
        return renderQuestion('frequency');
      case 'q-struggle':
        return renderQuestion('struggle');
      case 'q-goal':
        return renderQuestion('goal');

      case 'review1':
      case 'review2': {
        const r = REVIEWS[stepId];
        return (
          <>
            {eyebrow('From our community')}
            {headline(r.headline)}
            {content(<ReviewCard t={t} who={r.who} quote={r.quote} />)}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );
      }

      case 'goal-proof': {
        const story = GOAL_STORIES[answers.goal] || GOAL_STORIES.pro;
        return (
          <>
            {eyebrow("You're in good company")}
            {headline('Streamers with your goal love Stream Castly')}
            {subline('Viewers stay around twice as long when a live score is on screen — see above.')}
            {content(<ReviewCard t={t} who={story.who} quote={story.quote} />)}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );
      }

      case 'analyzing':
        return <AnalyzingStep t={t} onFinish={advance} />;

      case 'news':
        return (
          <>
            <View style={styles.spacer} />
            {headline('Some not-so-good news,\nand some great news.')}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );

      case 'news-bad':
        return (
          <>
            {eyebrow('The bad news is that', t.danger)}
            {headline(STRUGGLE_BAD[answers.struggle] || STRUGGLE_BAD.engage)}
            {subline(FREQ_MATH[answers.frequency] || FREQ_MATH.exploring)}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );

      case 'news-good':
        return (
          <>
            {eyebrow('The great news is that', t.success)}
            {headline(
              <>
                Stream Castly keeps your score <Text style={{color: t.success}}>live automatically</Text>
              </>,
            )}
            {subline(
              'Set it up once, reuse it for every match. Most streamers go from setup to live in under 5 minutes.',
            )}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );

      case 'overlay': {
        const boards = templatesForSport(answers.sport || 'padel');
        return (
          <>
            {headline(sportLabel ? `Choose your ${sportLabel} scoreboard` : 'Choose your scoreboard')}
            {subline(
              sportLabel
                ? `Every board below is a real broadcast design for ${sportLabel}, shown with your names. You can switch any time.`
                : 'Every board below is a real broadcast design, shown with your names. You can switch any time.',
            )}
            {content(
            <View style={styles.boardList}>
              {boards.map(b => {
                const selected = answers.scoreboardId === b.id;
                return (
                  <TouchableOpacity
                    key={b.id}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    onPress={() => {
                      // Through the same rule as the studio's library: the
                      // board layer SWAPS (or is created), so the pick is a
                      // real stack edit, not just a remembered id.
                      overlay.setStack(addFromLibrary(overlayStackRef.current, b.id));
                      set('boardPicked', true);
                    }}
                    style={[
                      styles.boardCard,
                      {backgroundColor: t.surfaceMuted, borderColor: selected ? t.accent : t.border},
                      selected && {shadowColor: t.accent, ...styles.ovlSelected},
                    ]}>
                    <ScoreboardPreview
                      scoreboardId={b.id}
                      sport={answers.sport}
                      teamA={answers.teamA}
                      teamB={answers.teamB}
                      width={boardW - 28}
                      style={styles.boardThumb}
                    />
                    <View style={styles.boardMeta}>
                      <View style={styles.boardText}>
                        <Text style={[styles.ovlLabel, {color: t.text}]}>{b.name}</Text>
                        <Text style={[styles.ovlSub, {color: t.textSubtle}]} numberOfLines={1}>
                          {b.description}
                        </Text>
                      </View>
                      {selected ? <CheckIcon size={18} color={t.accent} strokeWidth={2.5} /> : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>,
            )}
            <Text style={[styles.moreDesigns, {color: t.textSubtle}]}>More designs land with every update</Text>
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );
      }

      case 'customize':
        return (
          <>
            {headline('Make it yours')}
            {subline('Type below — the scoreboard above updates as you go.')}
            {content(
            <View style={styles.formCol}>
              <PlayerField
                t={t}
                label="Player A"
                placeholder="e.g. Alcaraz"
                value={answers.teamA}
                onChange={v => set('teamA', v)}
              />
              <PlayerField
                t={t}
                label="Player B"
                placeholder="e.g. Sinner"
                value={answers.teamB}
                onChange={v => set('teamB', v)}
              />
              <Text style={[styles.fieldHint, {color: t.textFaint}]}>
                Leave either blank to keep the default name.
              </Text>
              <View style={styles.colorField}>
                <SectionLabel tone="sub">Player A colour</SectionLabel>
                <ColorSwatchRow
                  selected={answers.colorA}
                  onSelect={c => set('colorA', c)}
                />
              </View>
              <View style={styles.colorField}>
                <SectionLabel tone="sub">Player B colour</SectionLabel>
                <ColorSwatchRow
                  selected={answers.colorB}
                  onSelect={c => set('colorB', c)}
                />
              </View>
            </View>,
            )}
            {/* Form steps stay top-aligned with the CTA pinned: a gap above the
                button is ordinary, a gap between the copy and the fields it
                describes breaks the read. */}
            <View style={styles.spacer} />
            {cta('Looks good', advance)}
          </>
        );

      case 'studio':
        return (
          <>
            {headline('Build your broadcast look')}
            {subline(
              answers.streamType === 'common'
                ? 'Titles, lower thirds, sponsors and announcements — add and arrange the graphics that go out on stream.'
                : 'Your scoreboard plus lower thirds, sponsors and title cards — add and arrange the graphics that go out on stream.',
            )}
            {content(
              <StudioStep
                answers={answers}
                overlay={overlay}
                onDragActiveChange={setLayersDragging}
              />,
            )}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );

      case 'scoring':
        return (
          <>
            {headline('Set your match rules')}
            {subline(
              `How ${sportLabel || 'match'} scoring works on your stream — you can change this any time.`,
            )}
            {content(
              <View style={styles.scoringCol}>
                <ScoringConfigEditor
                  sport={answers.sport || 'padel'}
                  scoring={
                    answers.scoringConfig ||
                    defaultScoringFor(answers.sport || 'padel')
                  }
                  onChange={cfg => set('scoringConfig', cfg)}
                  teamA={answers.teamA}
                  teamB={answers.teamB}
                />
              </View>,
            )}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );

      case 'details': {
        const defaultName =
          answers.streamType === 'common'
            ? 'My first live stream'
            : answers.teamA && answers.teamB
              ? `${answers.teamA} vs ${answers.teamB}`
              : `My first ${sportLabel || 'Padel'} stream`;
        return (
          <>
            {headline('Name your stream')}
            {subline('How it appears in your library and on your channel.')}
            {content(
            <View style={styles.formCol}>
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, {color: t.textMuted}]}>Stream name</Text>
                <TextField
                  value={answers.streamName}
                  onChangeText={v => set('streamName', v)}
                  placeholder={defaultName}
                  maxLength={80}
                  returnKeyType="done"
                />
              </View>
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, {color: t.textMuted}]}>Description</Text>
                <TextField
                  value={answers.streamDescription}
                  onChangeText={v => set('streamDescription', v)}
                  placeholder="Optional — shown under the video"
                  multiline
                  maxLength={500}
                  style={styles.descInput}
                />
              </View>
              <Text style={[styles.fieldHint, {color: t.textFaint}]}>
                Leave blank and we'll call it “{defaultName}”.
              </Text>
            </View>,
            )}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );
      }

      case 'destination': {
        const platform = PLATFORMS.find(pl => pl.id === answers.streamPlatform) || null;
        return (
          <>
            {headline('Where will you stream?')}
            {subline('Pick your destination — connect the account now or when you first go live.')}
            {content(
            <View style={styles.destGrid}>
              {PLATFORMS.map(pl => {
                const on = answers.streamPlatform === pl.id;
                return (
                  <TouchableOpacity
                    key={pl.id}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityState={{selected: on}}
                    onPress={() => {
                      set('streamPlatform', pl.id);
                      setViewfinderPref('platform', pl.id);
                    }}
                    style={[
                      styles.destTile,
                      {backgroundColor: t.surfaceMuted, borderColor: on ? t.accent : t.border},
                    ]}>
                    <PlatformGlyph id={pl.id} size={26} />
                    <Text style={[styles.destTileLabel, {color: t.text}]}>{pl.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>,
            )}
            {(() => {
              if (!platform) return null;
              // Configured = OAuth connected, or a key/URL saved for the
              // platform (for Custom RTMP the parts are the source of truth).
              const savedValue = platform.id === 'custom' ? destCustom?.url || '' : destKey;
              const savedLabel =
                platform.id === 'custom'
                  ? destCustom?.name || 'RTMP URL saved'
                  : platform.inputMode === 'streamKey'
                  ? `Stream key saved ${maskSecret(savedValue)}`
                  : 'RTMP URL saved';
              if (platform.oauth && destConn) {
                return (
                  <View style={[styles.destConnected, {backgroundColor: t.surfaceMuted, borderColor: t.border}]}>
                    <CheckIcon size={18} color={t.success} strokeWidth={2.5} />
                    <Text style={[styles.destConnectedText, {color: t.text}]} numberOfLines={1}>
                      Connected · {destConn.user?.displayName || destConn.user?.login || platform.label}
                    </Text>
                  </View>
                );
              }
              return (
                <Reveal delay={200} distance={10}>
                  {savedValue ? (
                    <View style={[styles.destConnected, {backgroundColor: t.surfaceMuted, borderColor: t.border}]}>
                      <CheckIcon size={18} color={t.success} strokeWidth={2.5} />
                      <Text style={[styles.destConnectedText, {color: t.text}]} numberOfLines={1}>
                        {savedLabel}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setDestSheetOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${platform.label} setup`}
                        hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
                        <Text style={[styles.destEditText, {color: t.accent}]}>Edit</Text>
                      </TouchableOpacity>
                    </View>
                  ) : platform.oauth ? (
                    <>
                      <Button
                        variant="secondary"
                        label={`Connect ${platform.label}`}
                        loading={connecting}
                        onPress={handleConnect}
                        style={styles.destConnectBtn}
                      />
                      <TouchableOpacity
                        onPress={() => setDestSheetOpen(true)}
                        accessibilityRole="button"
                        style={styles.destKeyLink}>
                        <Text style={[styles.destKeyLinkText, {color: t.textMuted}]}>
                          or add a stream key instead
                        </Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        label={platform.id === 'custom' ? 'Set up custom RTMP' : 'Add stream URL'}
                        onPress={() => setDestSheetOpen(true)}
                        style={styles.destConnectBtn}
                      />
                      <Text style={[styles.fieldHint, styles.destKeyHint, {color: t.textFaint}]}>
                        No account needed — add your stream URL now or when you go live.
                      </Text>
                    </>
                  )}
                </Reveal>
              );
            })()}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );
      }

      case 'quality': {
        const orientation = answers.orientation || 'landscape';
        const resolution = answers.resolution || '720p';
        const fps = answers.fps || 30;
        const bitrate = answers.bitrate || 2500000;
        return (
          <>
            {headline('Stream quality')}
            {subline('Sensible defaults are set — tune them if you know your connection.')}
            {content(
            <View style={styles.scoringCol}>
              <View style={styles.field}>
                <SectionLabel tone="sub">Orientation</SectionLabel>
                <ChipRow>
                  {Object.entries(ORIENTATION_META).map(([id, m]) => (
                    <Chip
                      key={id}
                      label={`${m.label} · ${m.ratio}`}
                      active={orientation === id}
                      onPress={() => set('orientation', id)}
                    />
                  ))}
                </ChipRow>
                <Text style={[styles.fieldHint, styles.orientationBlurb, {color: t.textFaint}]}>
                  {ORIENTATION_META[orientation].blurb}
                </Text>
              </View>
              <View style={styles.field}>
                <SectionLabel tone="sub">Resolution</SectionLabel>
                <ChipRow>
                  {RESOLUTION_OPTIONS.map(o => (
                    <Chip
                      key={o.label}
                      label={o.label}
                      active={resolution === o.label}
                      onPress={() => set('resolution', o.label)}
                    />
                  ))}
                </ChipRow>
              </View>
              <View style={styles.field}>
                <SectionLabel tone="sub">Frame rate</SectionLabel>
                <ChipRow>
                  {FPS_OPTIONS.map(o => (
                    <Chip
                      key={o.value}
                      label={o.label}
                      active={fps === o.value}
                      onPress={() => set('fps', o.value)}
                    />
                  ))}
                </ChipRow>
              </View>
              <View style={styles.field}>
                <SectionLabel tone="sub">Bitrate</SectionLabel>
                <ChipRow>
                  {BITRATE_OPTIONS.map(o => (
                    <Chip
                      key={o.value}
                      label={o.label}
                      active={bitrate === o.value}
                      onPress={() => set('bitrate', o.value)}
                    />
                  ))}
                </ChipRow>
              </View>
            </View>,
            )}
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );
      }

      case 'signup':
        return (
          <SignupStep
            t={t}
            user={user}
            onAuthed={handleAuthed}
            onNeedsConfirmation={handleNeedsConfirmation}
            onContinue={advance}
            headline={headline}
            subline={subline}
            summary={
              <SetupSummary
                t={t}
                sport={answers.streamType === 'common' ? null : answers.sport}
                sportLabel={answers.streamType === 'common' ? null : sportLabel}
                boardName={
                  answers.streamType === 'common'
                    ? 'Live graphics'
                    : getTemplate(answers.scoreboardId)?.name
                }
                title={streamDisplayName}
                nameA={nameA}
                nameB={nameB}
              />
            }
          />
        );

      case 'promise': {
        const items = [
          {Icon: VideoIcon, text: `Stream your first ${sportLabel || 'match'} with a broadcast-grade overlay`},
          {Icon: SmartphoneIcon, text: 'Score from your phone — updates appear on stream instantly'},
          {Icon: RepeatIcon, text: 'Reuse the same setup for every match, no rebuilds'},
        ];
        if (answers.experience === 'new') {
          items.splice(1, 0, {
            Icon: WrenchIcon,
            text: 'Connect YouTube or Twitch once — about 60 seconds, then never again',
          });
        } else {
          items.push({Icon: TrendingUpIcon, text: 'Keep viewers watching with an always-on live score'});
        }
        return (
          <>
            {headline('This week, Stream Castly will help you:')}
            <View style={styles.opts}>
              {items.map(({Icon, text}) => (
                <View key={text} style={[styles.opt, styles.promiseItem, {backgroundColor: t.surface, borderColor: t.border}]}>
                  <Icon size={21} color={t.accent} />
                  <Text style={[styles.promiseText, {color: t.text}]}>{text}</Text>
                </View>
              ))}
            </View>
            <View style={styles.spacer} />
            {cta('Continue', advance)}
          </>
        );
      }

      case 'success': {
        // Three honest endings: the stream is already saved to their account,
        // the account exists but needs email confirmation first, or they chose
        // to sign in later. Only the first can promise "it's waiting for you".
        const saved = streamSaved || !!user;
        return (
          <>
            {eyebrow('Setup complete', t.success)}
            <View style={styles.successTitleRow}>
              {headline("You're all set")}
              <PartyPopperIcon size={26} color={t.gold} />
            </View>
            {subline(
              saved
                ? `${streamDisplayName} is saved to your account and ready to go live — connect YouTube, Twitch or TikTok and start streaming.`
                : `${streamDisplayName} is ready to go live — connect YouTube, Twitch or TikTok and start streaming.`,
            )}
            {subline(
              pendingEmail
                ? `Tap the confirmation link we sent to ${pendingEmail}, then sign in — your stream will be waiting.`
                : saved
                ? "It's waiting on your home screen — open it whenever you're ready."
                : 'Sign in or create an account and your setup will be waiting.',
              [styles.planLine, {color: t.text}],
            )}
            <View style={styles.spacer} />
            {cta(saved && !pendingEmail ? 'Go to my streams' : 'Continue to sign in', finish, {
              green: true,
            })}
          </>
        );
      }

      default:
        return null;
    }
  };

  // With somewhere to return to, the arrow is live from the very first step —
  // that press is what leaves the funnel.
  const showBack =
    !step.noback && (historyRef.current.length > 0 || canExit);
  // The "I already have an account" escape hatch belongs where someone would
  // actually reach for it — the opening slides and the point they're asked to
  // sign up — not parked in the corner of all 22 steps.
  const showHeaderLogin =
    !user && (canExit || step.ch === 'intro' || stepId === 'signup');

  return (
    <View style={[styles.root, {backgroundColor: t.bg}]}>
      {/* "auth", not "screen": the funnel is a marketing surface with a lot of
          air around short copy, and the plain screen halo left the lower half a
          flat black rectangle. This adds the floor wash that fills it. */}
      <Backdrop variant="auth" />

      {/* One quiet bar instead of a branded header stacked on a progress
          strip: back, chapter segments, one optional text action. The logo
          and wordmark are gone — the user just came from the splash and
          knows what they opened; repeating it on all 22 steps only ate the
          space the content wanted. */}
      <View
        style={[
          styles.topBar,
          {paddingTop: insets.top + 8, paddingLeft: insets.left + 20, paddingRight: insets.right + 20},
        ]}>
        <TouchableOpacity
          onPress={back}
          disabled={!showBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={{top: 14, bottom: 14, left: 14, right: 14}}
          style={[styles.topBack, !showBack && styles.hidden]}>
          <BackIcon size={22} color={t.textMuted} />
        </TouchableOpacity>

        <View style={styles.segments}>
          {CHAPTERS.map((name, i) => (
            <View key={name} style={[styles.segment, {backgroundColor: t.surfaceMuted}]}>
              {i < chapterIdx ? (
                <View style={[styles.segmentFill, styles.segmentDone, {backgroundColor: t.accent}]} />
              ) : i === chapterIdx ? (
                <Animated.View
                  style={[
                    styles.segmentFill,
                    {
                      backgroundColor: t.accent,
                      width: segFill.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                    },
                  ]}
                />
              ) : null}
            </View>
          ))}
        </View>

        <View style={styles.topAction}>
          {step.skip ? (
            <TouchableOpacity
              onPress={() => go(step.skip)}
              accessibilityRole="button"
              hitSlop={{top: 14, bottom: 14, left: 14, right: 14}}>
              <Text style={[styles.topActionText, {color: t.textMuted}]}>Skip</Text>
            </TouchableOpacity>
          ) : showHeaderLogin ? (
            <TouchableOpacity
              onPress={exitToLogin}
              accessibilityRole="button"
              accessibilityLabel="Log in"
              hitSlop={{top: 14, bottom: 14, left: 14, right: 14}}>
              <Text style={[styles.topActionText, {color: t.textMuted}]}>Log in</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SlideIn key={stepId} dir={dir} style={styles.flex}>
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[
              styles.scroll,
              {
                paddingLeft: insets.left + 20,
                paddingRight: insets.right + 20,
                paddingBottom: insets.bottom + 20,
              },
            ]}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={!layersDragging}>
            {CENTRED_STEPS.has(stepId) || step.q ? <View style={styles.lead} /> : null}
            {step.q ? (
              <Text style={[styles.stepNo, {color: t.textSubtle}]}>
                Question {questionNumber} of {questionTotal}
              </Text>
            ) : null}
            {renderPreview()}
            {renderStep()}
          </ScrollView>
        </SlideIn>
      </KeyboardAvoidingView>

      {/* Manual key/URL entry for the picked destination — the same sheet the
          in-app setup screen and Stream Destinations use, saving to the same
          Keychain slots, so what's entered here is live-ready after signup. */}
      <StreamConfigSheet
        visible={destSheetOpen}
        platform={PLATFORMS.find(pl => pl.id === answers.streamPlatform) || null}
        initial={
          answers.streamPlatform === 'custom'
            ? {
                value: destCustom?.url || '',
                key: destCustom?.key || '',
                name: destCustom?.name || '',
                user: destCustom?.user || '',
                pass: destCustom?.pass || '',
              }
            : {value: destKey, handle: destHandle}
        }
        onCancel={() => setDestSheetOpen(false)}
        onSave={handleDestSheetSave}
        connection={
          destConn?.user
            ? {
                title: destConn.user.displayName || destConn.user.login,
                login: destConn.user.login,
                avatarUrl: destConn.user.avatarUrl,
              }
            : null
        }
        connecting={connecting}
        onConnect={handleConnect}
        onDisconnect={handleDestDisconnect}
      />
</View>
  );
}

// ── step-transition wrapper: fades + slides in from the travel direction ──
function SlideIn({dir, children, style}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(v, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [v]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [{translateX: v.interpolate({inputRange: [0, 1], outputRange: [38 * dir, 0]})}],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

// Hero icon circle for the intro slides — glowSoft fill, hairline border,
// accent glow, with a slow "breathe" loop so the hero feels alive.
/**
 * A photographic hero for the intro steps.
 *
 * WHY A CARD AND NOT A FULL-BLEED BACKGROUND. These are real photographs with
 * their own bright areas — a neon sign, a sunlit court, a phone screen — and
 * headline text laid over any of them is a legibility gamble that changes with
 * every crop. Framing the photo means the copy below it always sits on the
 * app's own surface, and the image gets to be an image rather than a texture.
 *
 * The gradient at the foot is what stops the picture ending in a hard line: it
 * carries the photo down into the page, so the card reads as part of the step
 * rather than pasted onto it. Drawn with react-native-svg because that is what
 * Backdrop already uses — a flat translucent View would be a band, not a fade.
 *
 * HEIGHT IS A SHARE OF THE SCREEN, not a fixed cap. A fixed one has to be set
 * for the smallest phone and then leaves a tall one with a band of dead space
 * above the photo — which is exactly what a 232pt cap did here. A third of the
 * window scales with the device and keeps the proportion of picture-to-copy
 * constant, and the clamp at each end is what stops a small screen losing its
 * button or a tablet turning the step into a poster.
 *
 * The source images are square, so a taller box also CROPS LESS: at ~1.2:1 both
 * keep their subject and most of their context, where 16:10 was cutting the
 * ring light off one and the tripod off the other.
 */
function HeroPhoto({t, source, accessibilityLabel}) {
  const {height: winH} = useWindowDimensions();
  const height = Math.round(Math.max(210, Math.min(winH * 0.34, 320)));
  return (
    // `alignSelf: 'stretch'` on the WRAPPER is load-bearing. Reveal renders a
    // bare Animated.View with no width of its own, and this sits inside
    // `heroCenter`, which centres rather than stretches its children — so the
    // wrapper is sized to its content while the content asks for `100%` of the
    // wrapper. That circle resolves to zero, and a zero-width box with a real
    // height and a 1pt border renders as a LINE. The hero this replaced was a
    // fixed 108pt logo tile, which is why nothing caught it until now.
    <Reveal delay={0} distance={14} style={styles.heroPhotoReveal}>
      <View
        style={[styles.heroPhoto, {height, borderColor: t.hairline, shadowColor: t.shadow}]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}>
        <Image source={source} style={styles.heroPhotoImg} resizeMode="cover" />
        <Svg style={styles.heroPhotoFade} pointerEvents="none">
          <Defs>
            <LinearGradient id="heroFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.bg} stopOpacity="0" />
              <Stop offset="1" stopColor={t.bg} stopOpacity="0.92" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroFade)" />
        </Svg>
      </View>
    </Reveal>
  );
}

function HeroBadge({t, children}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {toValue: 1, duration: 2100, easing: Easing.inOut(Easing.quad), useNativeDriver: true}),
        Animated.timing(v, {toValue: 0, duration: 2100, easing: Easing.inOut(Easing.quad), useNativeDriver: true}),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v]);
  return (
    <Animated.View
      style={[
        styles.heroBadge,
        {backgroundColor: t.glowSoft, borderColor: t.hairline, shadowColor: t.accent},
        {transform: [{scale: v.interpolate({inputRange: [0, 1], outputRange: [1, 1.055]})}]},
      ]}>
      {children}
    </Animated.View>
  );
}

// One node of the "tap → instant → on stream" flow strip on the second slide.
function FlowStep({t, Icon, label}) {
  return (
    <View style={styles.flowStep}>
      <View style={[styles.flowIcon, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
        <Icon size={21} color={t.accent} strokeWidth={1.9} />
      </View>
      <Text style={[styles.flowLabel, {color: t.textMuted}]}>{label}</Text>
    </View>
  );
}

function OptionRow({t, icon, label, selected, onPress, grid}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.opt,
        grid && styles.optGridItem,
        {backgroundColor: selected ? t.glowSoft : t.surface, borderColor: selected ? t.accent : t.border},
      ]}>
      {/* In the grid the icon sits in its own chip: a bare stroke glyph
          floating over a big empty card gave the tiles no centre of gravity,
          and selection had nothing to land on but the border. */}
      {grid ? (
        <View
          style={[
            styles.optIcon,
            {
              backgroundColor: selected ? t.accent : t.glowSoft,
              borderColor: selected ? t.accent : t.hairline,
            },
          ]}>
          {selected ? React.cloneElement(icon, {color: t.accentOn}) : icon}
        </View>
      ) : (
        icon
      )}
      <Text style={[styles.optLabel, grid && styles.optGridLabel, {color: t.text}]}>{label}</Text>
      {selected && !grid ? <CheckIcon size={18} color={t.accent} strokeWidth={2.5} /> : null}
    </TouchableOpacity>
  );
}

// Testimonial. The quote leads and the attribution follows it, the way a
// pull-quote actually reads — the old card opened with a star row and a name,
// so the thing the user came for started on line three. Highlighted phrases
// are accent, not gold: gold now means "rating" and nothing else.
function ReviewCard({t, who, quote, children}) {
  const initial = (who || '?').replace(/[^a-z0-9]/gi, '').charAt(0).toUpperCase();
  return (
    <View style={[styles.review, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
      <Text style={[styles.quoteMark, {color: t.accent}]}>“</Text>
      {quote ? (
        <Text style={[styles.reviewText, {color: t.text}]}>
          {quote.map((seg, i) => (
            <Text key={i} style={seg.hl ? [styles.bold, {color: t.accentBright}] : null}>
              {seg.t}
            </Text>
          ))}
        </Text>
      ) : (
        children
      )}
      <View style={[styles.reviewFoot, {borderTopColor: t.hairline}]}>
        <View style={[styles.avatar, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
          <Text style={[styles.avatarText, {color: t.accent}]}>{initial}</Text>
        </View>
        <Text style={[styles.reviewWho, {color: t.text}]} numberOfLines={1}>
          {who}
        </Text>
        <View style={styles.stars}>
          {Array.from({length: 5}).map((_, i) => (
            <StarIcon key={i} size={13} color={t.gold} fill={t.gold} />
          ))}
        </View>
      </View>
    </View>
  );
}

// Floating sport glyphs on the transition step. Laid out as a deliberate arc —
// biggest in the middle, dropping and shrinking toward the edges — rather than
// the absolute-positioned scatter it started as, which read as five chips that
// happened to land where they did. Spaced by flex, so it holds on any width.
const FLOATS = [
  {sport: 'padel', drop: 54, size: 44, delay: 0},
  {sport: 'tennis', drop: 20, size: 50, delay: 420},
  {sport: 'badminton', drop: 0, size: 58, delay: 840, hero: true},
  {sport: 'pickleball', drop: 20, size: 50, delay: 1260},
  {sport: 'tabletennis', drop: 54, size: 44, delay: 1680},
];

function FloatZone({t}) {
  return (
    <View style={styles.floatZone}>
      {FLOATS.map(f => (
        <Bob key={f.sport} delay={f.delay} style={{marginTop: f.drop}}>
          <View
            style={[
              styles.floatChip,
              {
                width: f.size,
                height: f.size,
                borderRadius: f.size / 3.1,
                backgroundColor: f.hero ? t.glowSoft : t.elevated,
                borderColor: f.hero ? t.accent : t.hairline,
              },
            ]}>
            <SportGlyph sport={f.sport} size={f.size * 0.5} color={f.hero ? t.accent : t.accentBright} />
          </View>
        </Bob>
      ))}
    </View>
  );
}

function Bob({children, delay, style}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {toValue: 1, duration: 1700, easing: Easing.inOut(Easing.quad), useNativeDriver: true}),
        Animated.timing(v, {toValue: 0, duration: 1700, easing: Easing.inOut(Easing.quad), useNativeDriver: true}),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, delay]);
  return (
    <Animated.View
      style={[
        styles.floatItem,
        style,
        {transform: [{translateY: v.interpolate({inputRange: [0, 1], outputRange: [0, -12]})}]},
      ]}>
      {children}
    </Animated.View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const RING = {size: 170, r: 72, dash: 452, sw: 12};

// What the percentage is actually counting. A bare number climbing to 100 is a
// spinner with extra steps; naming the work makes the same four seconds read as
// something being done rather than time being taken.
const BUILD_TASKS = [
  {at: 0, label: 'Matching your sport'},
  {at: 34, label: 'Choosing your board layout'},
  {at: 70, label: 'Personalising your setup'},
];

function AnalyzingStep({t, onFinish}) {
  const anim = useRef(new Animated.Value(0)).current;
  const [pct, setPct] = useState(0);
  const [ri, setRi] = useState(0);
  // Rotating testimonials used to hard-cut every 1.4s, which read as a glitch.
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const id = anim.addListener(({value}) => setPct(Math.round(value * 100)));
    const a = Animated.timing(anim, {
      toValue: 1,
      duration: 4000,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    });
    let done = false;
    a.start(({finished}) => {
      if (finished && !done) {
        done = true;
        setTimeout(onFinish, 400);
      }
    });
    const rot = setInterval(() => {
      Animated.timing(fade, {toValue: 0, duration: 180, useNativeDriver: true}).start(({finished}) => {
        if (!finished) return;
        setRi(i => i + 1);
        Animated.timing(fade, {toValue: 1, duration: 260, useNativeDriver: true}).start();
      });
    }, 1600);
    return () => {
      done = true;
      anim.removeListener(id);
      a.stop();
      clearInterval(rot);
    };
  }, [anim, onFinish, fade]);

  const review = ROTATING_REVIEWS[ri % ROTATING_REVIEWS.length];
  const half = RING.size / 2;
  const task = BUILD_TASKS.filter(s => pct >= s.at).pop() || BUILD_TASKS[0];
  return (
    <>
      <Text style={[styles.eyebrow, {color: t.accentBright}]}>One moment</Text>
      <Text style={[styles.headline, {color: t.text}]}>Building your setup…</Text>
      <View style={styles.ringWrap}>
        <Svg width={RING.size} height={RING.size}>
          <Circle cx={half} cy={half} r={RING.r} stroke={t.surfaceMuted} strokeWidth={RING.sw} fill="none" />
          <AnimatedCircle
            cx={half}
            cy={half}
            r={RING.r}
            stroke={t.accent}
            strokeWidth={RING.sw}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${RING.dash}`}
            strokeDashoffset={anim.interpolate({inputRange: [0, 1], outputRange: [RING.dash, 0]})}
            transform={`rotate(-90 ${half} ${half})`}
          />
        </Svg>
        <Text style={[styles.pct, {color: t.text}]}>{pct}%</Text>
      </View>
      <Text style={[styles.buildTask, {color: t.textMuted}]}>{task.label}…</Text>
      <Animated.View style={{opacity: fade}}>
        <ReviewCard t={t} who={review.who}>
          <Text style={[styles.reviewText, {color: t.text}]}>{review.text}</Text>
        </ReviewCard>
      </Animated.View>
      <View style={styles.spacer} />
    </>
  );
}

function PlayerField({t, label, placeholder, value, onChange}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, {color: t.textSubtle}]}>{label.toUpperCase()}</Text>
      <TextField
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        maxLength={18}
        autoCorrect={false}
      />
    </View>
  );
}

// "Save your scoreboard" is an abstraction until you say what the scoreboard
// is. This names the thing being saved, right above the button that saves it.
function SetupSummary({t, sport, sportLabel, boardName, title, nameA, nameB}) {
  const meta = [sportLabel, boardName].filter(Boolean).join(' · ');
  const heading = title || `${nameA} vs ${nameB}`;
  return (
    <View style={[styles.summary, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
      <View style={[styles.summaryIcon, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
        {sport ? <SportGlyph sport={sport} size={22} color={t.accent} /> : <ZapIcon size={20} color={t.accent} />}
      </View>
      <View style={styles.summaryText}>
        <Text style={[styles.summaryTitle, {color: t.text}]} numberOfLines={1}>
          {heading}
        </Text>
        {meta ? (
          <Text style={[styles.summarySub, {color: t.textSubtle}]} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <CheckIcon size={18} color={t.accent} strokeWidth={2.5} />
    </View>
  );
}

function SignupStep({t, user, onAuthed, onNeedsConfirmation, onContinue, headline, subline, summary}) {
  const [saving, setSaving] = useState(false);

  // Already signed in (they came back to the funnel on an existing session):
  // the stream still has to be written for THIS account, so route Continue
  // through the same handler rather than plain advance. `false` = they didn't
  // sign up here, so no plan ask is owed.
  if (user) {
    return (
      <>
        {headline('Your scoreboard is saved')}
        {subline(`You're signed in as ${user.email} — your setup will be waiting on any device.`)}
        <View style={styles.spacer} />
        <Button
          variant="primary"
          size="lg"
          label="Continue"
          loading={saving}
          onPress={async () => {
            setSaving(true);
            try {
              await onAuthed(user, false);
            } finally {
              setSaving(false);
            }
          }}
          style={styles.cta}
        />
      </>
    );
  }
  return (
    <>
      {headline('Save your scoreboard')}
      {subline("Your setup is ready — create a free account so it's waiting for you on any device.")}
      {summary ? <Reveal delay={170} distance={12}>{summary}</Reveal> : null}
      <SignupForm
        onAuthed={onAuthed}
        onNeedsConfirmation={onNeedsConfirmation}
        onSkip={onContinue}
      />
      <Text style={[styles.fineprint, {color: t.textFaint}]}>Free to start · no card needed yet</Text>
      <View style={styles.spacer} />
    </>
  );
}
