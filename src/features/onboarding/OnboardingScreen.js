import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useTheme} from '../../theme/ThemeContext';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg, {Circle} from 'react-native-svg';
import {
  Backdrop,
  Button,
  TextField,
  Reveal,
  BackIcon,
  CheckIcon,
  StarIcon,
  PartyPopperIcon,
  VideoIcon,
  SmartphoneIcon,
  RepeatIcon,
  WrenchIcon,
  TrendingUpIcon,
  ZapIcon,
  LiveIcon,
  ChevronRightIcon,
} from '../../components/ui';
import {PlatformGlyph} from '../streaming/platformIcons';
import SignupForm from '../auth/SignupForm';
import {useAuth} from '../auth/AuthContext';
import {ensureOnboardingStream} from './profile';
import {SPORT_LIST, SPORTS} from '../streaming/scoring';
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
]);

export default function OnboardingScreen({onDone}) {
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
    teamA: '',
    teamB: '',
    billing: 'monthly',
    claimed: null,
    plan: null,
  });
  const set = useCallback((k, v) => setAnswers(a => ({...a, [k]: v})), []);

  const step = STEPS.find(s => s.id === stepId) || STEPS[0];
  const sportLabel = answers.sport ? SPORTS[answers.sport]?.label : null;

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

  // Handoff flags (completed / signedUpInFunnel / plan) live in their own ref,
  // NOT folded into answersRef — that one is reassigned from state on every
  // render, which would silently drop them.
  const handoffRef = useRef({});

  // MERGES into the stored profile rather than overwriting it: profile.js
  // writes its own bookkeeping there (the per-user stream ledger), and a later
  // persist() must not wipe it. Handoff flags are written last so they win over
  // the matching untouched defaults in `answers` (e.g. plan: null).
  const persist = useCallback(async extra => {
    if (extra) handoffRef.current = {...handoffRef.current, ...extra};
    try {
      const raw = await AsyncStorage.getItem(PROFILE_KEY);
      const stored = raw ? JSON.parse(raw) : {};
      await AsyncStorage.setItem(
        PROFILE_KEY,
        JSON.stringify({...stored, ...answersRef.current, ...handoffRef.current}),
      );
    } catch {}
  }, []);

  const finish = useCallback(async () => {
    // `completed` is what makes the funnel's stream eligible to be created —
    // set here so the skip-signup path still gets its stream on first sign-in.
    //
    // The one subscription ask happens AFTER login, and ONLY for people who
    // created their account in this funnel. A returning user who just signed in
    // never asked for a plan and must not be met by a paywall.
    const extra = {completed: true};
    if (handoffRef.current.signedUpInFunnel) extra.plan = 'pro';
    await persist(extra);
    onDone();
  }, [persist, onDone]);

  // Header "Log in": this user already has an account and isn't building a
  // stream here. Keep their answers in case they come back, but record neither
  // completion nor a plan intent — so nothing is seeded into their existing
  // account and no paywall greets them.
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
    setDir(back ? -1 : 1);
    if (!back) historyRef.current.push(stepIdRef.current);
    setStepId(id);
  }, []);

  const goRef = useRef(go);
  goRef.current = go;

  // Stable across renders so timers/animation callbacks can safely advance.
  const advance = useCallback(() => {
    const i = STEPS.findIndex(s => s.id === stepIdRef.current);
    if (i < 0 || i >= STEPS.length - 1) return;
    let target = STEPS[i + 1].id;
    if (target === 'signup' && userRef.current) target = 'promise';
    goRef.current(target);
  }, []);

  const back = useCallback(() => {
    // Skip transient steps (e.g. the auto-advancing "Building your setup…"
    // loader) — landing back on one would immediately force the user forward.
    let prev = historyRef.current.pop();
    while (prev && STEPS.find(s => s.id === prev)?.transient) {
      prev = historyRef.current.pop();
    }
    if (prev) go(prev, {back: true});
  }, [go]);

  const select = useCallback(
    (q, v) => {
      set(q, v);
      setTimeout(advance, 300);
    },
    [set, advance],
  );

  // Picking the sport also locks in that sport's default board, so the real
  // scoreboard preview can appear from the very next step.
  const selectSport = useCallback(
    id => {
      setAnswers(a => ({...a, sport: id, scoreboardId: SPORTS[id].defaultScoreboardId}));
      setTimeout(advance, 300);
    },
    [advance],
  );

  // Account created (or signed into) from inside the funnel. This is where the
  // configured stream becomes real: the answers are persisted, then written to
  // Supabase immediately, so "your scoreboard is saved" is literally true and
  // the stream survives regardless of what the user does next. A failure here
  // is never fatal — nothing is recorded, and Home retries on first arrival.
  // `signedUp` distinguishes an account created here (which earns the one
  // post-login plan ask) from a session that already existed when the funnel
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

  const isRacket = true; // every sport in the registry scores player-vs-player
  const nameA = answers.teamA || (isRacket ? 'Player A' : 'Home');
  const nameB = answers.teamB || (isRacket ? 'Player B' : 'Away');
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
    return (
      <Reveal delay={40} distance={12} style={styles.preview}>
        <CourtCard caption={caption}>
          <ScoreboardPreview
            scoreboardId={answers.scoreboardId}
            sport={answers.sport}
            teamA={answers.teamA}
            teamB={answers.teamB}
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
            <View style={styles.spacer} />
            <View style={styles.heroCenter}>
              <Reveal delay={0} distance={12}>
                <Image
                  source={require('../../assets/images/streamcastly-logo.png')}
                  style={[styles.heroLogo, {shadowColor: t.accent}]}
                  resizeMode="cover"
                />
              </Reveal>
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
            <View style={styles.spacer} />
            <View style={styles.heroCenter}>
              <HeroBadge t={t}>
                <SmartphoneIcon size={38} color={t.accent} strokeWidth={1.9} />
              </HeroBadge>
              <View style={styles.heroGap} />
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
                      set('scoreboardId', b.id);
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
            </View>,
            )}
            {/* Form steps stay top-aligned with the CTA pinned: a gap above the
                button is ordinary, a gap between the copy and the fields it
                describes breaks the read. */}
            <View style={styles.spacer} />
            {cta('Looks good', advance)}
          </>
        );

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
                sport={answers.sport}
                sportLabel={sportLabel}
                boardName={getTemplate(answers.scoreboardId)?.name}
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
                ? `${nameA} vs ${nameB} is saved to your account and ready to go live — connect YouTube, Twitch or TikTok and start streaming.`
                : `${nameA} vs ${nameB} is ready to go live — connect YouTube, Twitch or TikTok and start streaming.`,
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

  const showBack = !step.noback && historyRef.current.length > 0;
  // The "I already have an account" escape hatch belongs where someone would
  // actually reach for it — the opening slides and the point they're asked to
  // sign up — not parked in the corner of all 22 steps.
  const showHeaderLogin = !user && (step.ch === 'intro' || stepId === 'signup');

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
            keyboardShouldPersistTaps="handled">
            {CENTRED_STEPS.has(stepId) || step.q ? <View style={styles.lead} /> : null}
            {step.q ? (
              <Text style={[styles.stepNo, {color: t.textSubtle}]}>
                Question {step.q} of 6
              </Text>
            ) : null}
            {renderPreview()}
            {renderStep()}
          </ScrollView>
        </SlideIn>
      </KeyboardAvoidingView>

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
function SetupSummary({t, sport, sportLabel, boardName, nameA, nameB}) {
  const meta = [sportLabel, boardName].filter(Boolean).join(' · ');
  return (
    <View style={[styles.summary, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
      <View style={[styles.summaryIcon, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
        {sport ? <SportGlyph sport={sport} size={22} color={t.accent} /> : <ZapIcon size={20} color={t.accent} />}
      </View>
      <View style={styles.summaryText}>
        <Text style={[styles.summaryTitle, {color: t.text}]} numberOfLines={1}>
          {nameA} vs {nameB}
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
