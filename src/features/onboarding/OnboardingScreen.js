import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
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
import Svg, {Defs, LinearGradient, Stop, Rect} from 'react-native-svg';
import {
  Backdrop,
  Button,
  Reveal,
  BackIcon,
  CheckIcon,
  TrophyIcon,
  ClapperboardIcon,
} from '../../components/ui';
import {useAuth} from '../auth/AuthContext';
import {SPORT_LIST, SPORTS} from '../streaming/scoring';
import {useOverlayStack} from '../streaming/overlays';
import OverlayTile from '../streaming/overlays/OverlayTile';
import {catalogFor} from '../../components/overlays/catalog';
import {
  defaultScoringFor,
  seedStack,
  addFromLibrary,
  removeFromLibrary,
  applySportChange,
} from './studioStack';
import {templatesForSport} from '../../components/scoreboards';
import ScoreboardPreview from '../../components/ScoreboardPreview';
import SportGlyph from './SportGlyph';
import {STEPS, CHAPTERS, chapterProgress} from './content';
import styles from './OnboardingScreen.styles';

const PROFILE_KEY = 'pref:onboardingProfile';

// A general live stream never sees the sport question.
const SPORTS_ONLY_STEPS = new Set(['q-sport']);

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

// `onCancel`: the funnel was entered from a screen the user can be returned to
// (Welcome's "Get started", Login's "Create one") rather than on first launch.
// Given one, the funnel becomes fully backable — the top-left arrow steps back
// through the answers and, on the first step, leaves the funnel — and the
// header's "Log in" action is offered on every step rather than only on the
// intro slides.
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
  // here (not in a child step) because each step's subtree remounts on
  // navigation; a ref mirrors it for persist(), which must not re-render.
  const overlay = useOverlayStack({initialStack: [], staged: false});
  const overlayStackRef = useRef(overlay.stack);
  overlayStackRef.current = overlay.stack;

  // Keep the legacy scoreboardId mirror in step with the stack's board layer.
  const primaryBoardId =
    overlay.stack.find(o => o.category === 'scoreboard')?.catalogId ?? null;
  useEffect(() => {
    if (primaryBoardId && primaryBoardId !== answersRef.current.scoreboardId) {
      set('scoreboardId', primaryBoardId);
    }
  }, [primaryBoardId, set]);

  // First arrival on overlays with nothing built yet (sports, no tap) — seed
  // the sport's default board so Continue still writes a real stack. Common
  // streams stay empty: a clean feed the user adds titles/lower thirds to.
  useEffect(() => {
    if (
      stepId === 'overlay' &&
      overlayStackRef.current.length === 0 &&
      answersRef.current.streamType !== 'common'
    ) {
      overlay.setStack(seedStack(answersRef.current.sport));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepId]);

  const step = STEPS.find(s => s.id === stepId) || STEPS[0];
  const sportLabel = answers.sport ? SPORTS[answers.sport]?.label : null;

  // "Question n of m" over the questions the user will ACTUALLY see — a general
  // live stream drops the sport question. Derived, never hand-numbered.
  const visibleQuestionSteps = STEPS.filter(
    s => s.q && !(answers.streamType === 'common' && SPORTS_ONLY_STEPS.has(s.id)),
  );
  const questionNumber = visibleQuestionSteps.findIndex(s => s.id === stepId) + 1;
  const questionTotal = visibleQuestionSteps.length;

  const {index: chapterIdx, fill: chapterFill} = chapterProgress(stepId);
  const segFill = useRef(new Animated.Value(chapterFill)).current;
  const lastChapter = useRef(chapterIdx);
  useEffect(() => {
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
  // one-shot handoff flag), and a later persist() must not wipe it.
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
    let stack = overlayStackRef.current;
    if (answersRef.current.streamType !== 'common' && stack.length === 0) {
      stack = seedStack(answersRef.current.sport);
      overlay.setStack(stack);
      overlayStackRef.current = stack;
    }
    await persist({completed: true});
    onDone('Register');
  }, [persist, onDone, overlay]);

  // Header "Log in": this user already has an account and isn't building a
  // stream here. Keep their answers in case they come back, but don't record
  // completion — so nothing is seeded into their existing account.
  const exitToLogin = useCallback(async () => {
    await persist();
    onDone('Login');
  }, [persist, onDone]);

  const stepIdRef = useRef(stepId);
  stepIdRef.current = stepId;

  const go = useCallback((id, {back = false} = {}) => {
    if (id === stepIdRef.current) return;
    const leaving = STEPS.find(s => s.id === stepIdRef.current);
    if (leaving?.ch === 'design') persist();
    setDir(back ? -1 : 1);
    if (!back) historyRef.current.push(stepIdRef.current);
    setStepId(id);
  }, [persist]);

  const goRef = useRef(go);
  goRef.current = go;

  const finishRef = useRef(finish);
  finishRef.current = finish;

  // Stable across renders so timers can safely advance. A COMMON stream has
  // no sport pick, so that step is walked over. Overlay is the last step —
  // advancing from it ends the funnel.
  const advance = useCallback(() => {
    const i = STEPS.findIndex(s => s.id === stepIdRef.current);
    if (i < 0) return;
    let j = i + 1;
    while (
      j < STEPS.length &&
      answersRef.current.streamType === 'common' &&
      SPORTS_ONLY_STEPS.has(STEPS[j].id)
    ) {
      j++;
    }
    if (j >= STEPS.length) {
      finishRef.current();
      return;
    }
    goRef.current(STEPS[j].id);
  }, []);

  const exitFunnel = useCallback(async () => {
    await persist();
    onCancel?.();
  }, [persist, onCancel]);

  const back = useCallback(() => {
    const prev = historyRef.current.pop();
    if (prev) go(prev, {back: true});
    else if (canExit) exitFunnel();
  }, [go, canExit, exitFunnel]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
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

  // Picking the sport also locks in that sport's default board. Re-picking the
  // SAME sport (back-nav) must not touch the stack the user already edited.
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
      if (changed) {
        overlay.setStack(
          overlayStackRef.current.length
            ? applySportChange(overlayStackRef.current, id)
            : seedStack(id),
        );
      }
      setTimeout(advance, 300);
    },
    [advance, overlay],
  );

  const {width: winW} = useWindowDimensions();
  const boardW = Math.min(400, winW - insets.left - insets.right - 76);

  const tileColors = useMemo(
    () => ({
      surface: t.elevated,
      border: t.hairline,
      borderActive: t.accent,
      previewBg: t.surfaceMuted,
      text: t.text,
      textSubtle: t.textSubtle,
      addBg: t.accent,
      addOn: t.accentOn,
      removeBg: t.surfaceMuted,
      danger: t.danger,
      success: t.success,
    }),
    [t],
  );

  const commonOverlays = useMemo(
    () => catalogFor().filter(o => o.category !== 'scoreboard' && o.sports == null),
    [],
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
  const cta = (label, onPress) => (
    <Reveal delay={230} distance={10} style={styles.ctaWrap}>
      <Button variant="primary" size="lg" label={label} onPress={onPress} style={styles.cta} />
    </Reveal>
  );
  const content = (children, delay = 180) => (
    <Reveal delay={delay} distance={16}>
      {children}
    </Reveal>
  );

  const renderStep = () => {
    switch (stepId) {
      case 'intro1':
        return (
          <>
            <View style={styles.spacerTight} />
            <View style={styles.heroCenter}>
              <HeroPhoto
                t={t}
                source={require('../../assets/images/onboarding-studio.jpg')}
                accessibilityLabel="A creator streaming in a studio, under a Stream Castly sign"
              />
              {headline('Overlays for your live streams', styles.centerText)}
              {subline('From your phone. No design needed.', styles.centerText)}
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
              <HeroPhoto
                t={t}
                source={require('../../assets/images/onboarding-court.jpg')}
                accessibilityLabel="A phone on a tripod streaming a padel match, with live comments on screen"
              />
              {headline('Score with a tap', styles.centerText)}
              {subline('Viewers see it instantly.', styles.centerText)}
            </View>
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
              Sports gets a live scoreboard. General gets titles, lower thirds
              and announcements.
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

      case 'overlay': {
        const isCommon = answers.streamType === 'common';
        if (isCommon) {
          const added = new Set(overlay.stack.map(o => o.catalogId));
          return (
            <>
              {headline('Choose your overlays')}
              {subline('Tap to add. You can change these later.')}
              {content(
                <View style={styles.ovlGrid}>
                  {chunk(commonOverlays, 2).map(row => (
                    <View key={row[0].id} style={styles.ovlRow}>
                      {row.map(item => (
                        <OverlayTile
                          key={item.id}
                          item={item}
                          added={added.has(item.id)}
                          removable
                          sport={null}
                          colors={tileColors}
                          onAdd={id =>
                            overlay.setStack(addFromLibrary(overlayStackRef.current, id, null))
                          }
                          onRemove={id =>
                            overlay.setStack(removeFromLibrary(overlayStackRef.current, id))
                          }
                        />
                      ))}
                      {row.length === 1 ? <View style={styles.ovlRowFill} /> : null}
                    </View>
                  ))}
                </View>,
              )}
              <View style={styles.spacer} />
              {cta('Done', finish)}
            </>
          );
        }

        const boards = templatesForSport(answers.sport || 'padel');
        return (
          <>
            {headline(sportLabel ? `Choose your ${sportLabel} overlays` : 'Choose your overlays')}
            {subline('Tap to pick. You can switch any time.')}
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
                          {b.description ? (
                            <Text style={[styles.ovlSub, {color: t.textSubtle}]} numberOfLines={1}>
                              {b.description}
                            </Text>
                          ) : null}
                        </View>
                        {selected ? <CheckIcon size={18} color={t.accent} strokeWidth={2.5} /> : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>,
            )}
            <View style={styles.spacer} />
            {cta('Done', finish)}
          </>
        );
      }

      default:
        return null;
    }
  };

  const showBack = historyRef.current.length > 0 || canExit;
  const showHeaderLogin = !user;

  return (
    <View style={[styles.root, {backgroundColor: t.bg}]}>
      <Backdrop variant="auth" />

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
          {showHeaderLogin ? (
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
            keyboardShouldPersistTaps="handled">
            {step.q ? <View style={styles.lead} /> : null}
            {step.q ? (
              <Text style={[styles.stepNo, {color: t.textSubtle}]}>
                Question {questionNumber} of {questionTotal}
              </Text>
            ) : null}
            {renderStep()}
          </ScrollView>
        </SlideIn>
      </KeyboardAvoidingView>
    </View>
  );
}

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
