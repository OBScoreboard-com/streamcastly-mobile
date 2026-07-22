import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  Animated,
  Easing,
  Modal,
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
  dialog,
  BackIcon,
  CheckIcon,
  StarIcon,
  CloseIcon,
  GiftIcon,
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
import {GoogleGIcon} from '../auth/icons';
import {useAuth} from '../auth/AuthContext';
import {SPORT_LIST, SPORTS} from '../streaming/scoring';
import {templatesForSport} from '../../components/scoreboards';
import ScoreboardPreview from '../../components/ScoreboardPreview';
import SportGlyph from './SportGlyph';
import {CourtCard, ChartCard, Confetti} from './ScoreBug';
import {
  STEPS,
  QUESTIONS,
  REVIEWS,
  GOAL_STORIES,
  ROTATING_REVIEWS,
  STRUGGLE_BAD,
  FREQ_MATH,
  PLANS,
} from './content';
import styles from './OnboardingScreen.styles';

const PROFILE_KEY = 'pref:onboardingProfile';

// The live preview only exists once it can be real: after the user picked a
// sport and a board. Everything earlier stays content-only — no dummy boards.
const PREVIEW_STEPS = {
  customize: 'Updating live as you type',
  success: 'Ready to go live',
};

export default function OnboardingScreen({onDone}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const {user, signInGoogle, signUpEmail} = useAuth();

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

  const prog = useRef(new Animated.Value(STEPS[0].prog)).current;
  useEffect(() => {
    Animated.spring(prog, {
      toValue: step.prog,
      useNativeDriver: false,
      friction: 9,
      tension: 50,
    }).start();
  }, [prog, step.prog]);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const persist = useCallback(() => {
    AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(answersRef.current)).catch(() => {});
  }, []);
  const finish = useCallback(() => {
    persist();
    onDone();
  }, [persist, onDone]);

  const userRef = useRef(user);
  userRef.current = user;
  const stepIdRef = useRef(stepId);
  stepIdRef.current = stepId;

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

  // Pricing exit intent: first skip/close shows the 50%-off offer, second exits.
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerSecs, setOfferSecs] = useState(600);
  const offerShownRef = useRef(false);
  useEffect(() => {
    if (!offerOpen) return;
    const int = setInterval(() => setOfferSecs(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(int);
  }, [offerOpen]);
  const tryExitPricing = () => {
    if (!offerShownRef.current) {
      offerShownRef.current = true;
      setOfferSecs(600);
      setOfferOpen(true);
    } else {
      set('claimed', 'skipped');
      go('success');
    }
  };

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
            </View>,
            )}
            <View style={styles.spacer} />
            {cta('Looks good', advance)}
          </>
        );

      case 'signup':
        return (
          <SignupStep
            t={t}
            user={user}
            signInGoogle={signInGoogle}
            signUpEmail={signUpEmail}
            onContinue={advance}
            headline={headline}
            subline={subline}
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

      case 'pricing': {
        const rec = answers.frequency === 'exploring' ? 'hobby' : 'studio';
        const recName = PLANS.find(p => p.key === rec).name;
        return (
          <>
            <View style={styles.priceHead}>
              {eyebrow('Your scoreboard is ready')}
              {headline('Start with 7 days free', styles.centerText)}
              {subline(
                <>
                  Pick a plan, add a card, get your first 7 days free. Based on your answers we recommend{' '}
                  <Text style={[styles.bold, {color: t.text}]}>{recName}</Text>.
                </>,
                styles.centerText,
              )}
              <View style={[styles.billToggle, {backgroundColor: t.surface, borderColor: t.border}]}>
                {['monthly', 'annual'].map(b => {
                  const on = answers.billing === b;
                  return (
                    <TouchableOpacity
                      key={b}
                      accessibilityRole="button"
                      onPress={() => set('billing', b)}
                      style={[styles.billBtn, on && {backgroundColor: t.accent}]}>
                      <Text style={[styles.billText, {color: on ? t.accentOn : t.textSubtle}]}>
                        {b === 'monthly' ? 'Monthly' : 'Annual'}
                        {b === 'annual' ? <Text style={[styles.saveTag, {color: on ? t.accentOn : t.success}]}>  SAVE 60%</Text> : null}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            {PLANS.map(p => (
              <PlanCard
                key={p.key}
                t={t}
                plan={p}
                billing={answers.billing}
                recommended={p.key === rec}
                onChoose={() => {
                  set('plan', p.key);
                  set('claimed', 'trial');
                  go('success');
                }}
              />
            ))}
            <TouchableOpacity style={styles.skipRow} onPress={tryExitPricing} accessibilityRole="button">
              <Text style={[styles.skipPlanText, {color: t.textMuted}]}>Skip for now →</Text>
            </TouchableOpacity>
            <Text style={[styles.trust, {color: t.textSubtle}]}>
              Cancel anytime · no charge before day 7 · 10,000+ streamers
            </Text>
          </>
        );
      }

      case 'success':
        return (
          <>
            {eyebrow('Setup complete', t.success)}
            <View style={styles.successTitleRow}>
              {headline("You're all set")}
              <PartyPopperIcon size={26} color={t.gold} />
            </View>
            {subline(
              `${nameA} vs ${nameB} is ready to go live — connect YouTube, Twitch or TikTok and start streaming.`,
            )}
            {subline(
              answers.claimed === 'discount'
                ? '50% off your first month of Studio — applied.'
                : answers.claimed === 'trial'
                ? 'Your 7-day free trial has started.'
                : "You're on the free plan — upgrade anytime.",
              [styles.planLine, {color: t.text}],
            )}
            <View style={styles.spacer} />
            {cta('Open my dashboard', finish, {green: true})}
          </>
        );

      default:
        return null;
    }
  };

  const showBack = !step.noback && historyRef.current.length > 0;
  const showHeaderLogin = !user && stepId !== 'success';

  return (
    <View style={[styles.root, {backgroundColor: t.bg}]}>
      <Backdrop variant="screen" />

      <View style={[styles.hdr, {paddingTop: insets.top + 10}]}>
        <View style={[styles.logoChip, {backgroundColor: t.surface, borderColor: t.hairline}]}>
          <Image source={require('../../assets/images/streamcastly-logo.png')} style={styles.logo} resizeMode="cover" />
        </View>
        <Text style={[styles.wordmark, {color: t.text}]}>
          Stream <Text style={styles.bold}>Castly</Text>
        </Text>
        {showHeaderLogin ? (
          <TouchableOpacity
            onPress={finish}
            accessibilityRole="button"
            accessibilityLabel="Log in"
            style={[styles.loginPill, {backgroundColor: t.surfaceAlt, borderColor: t.borderStrong}]}>
            <Text style={[styles.loginPillText, {color: t.text}]}>Log in</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Progress: inset pill track + spring fill with a glowing "comet" head. */}
      <View style={[styles.progressTrack, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
        <Animated.View
          style={[
            styles.progressFill,
            {
              backgroundColor: t.accent,
              width: prog.interpolate({inputRange: [0, 100], outputRange: ['0%', '100%']}),
            },
          ]}
        />
        <Animated.View
          style={[
            styles.progressDot,
            {
              backgroundColor: t.accentBright,
              shadowColor: t.accent,
              left: prog.interpolate({inputRange: [0, 100], outputRange: ['0%', '100%']}),
            },
          ]}
        />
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
            <View style={styles.navRow}>
              {showBack ? (
                <TouchableOpacity
                  onPress={back}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  style={[styles.backBtn, {backgroundColor: t.surface, borderColor: t.border}]}>
                  <BackIcon size={19} color={t.text} />
                </TouchableOpacity>
              ) : (
                <View style={styles.backStub} />
              )}
              {step.q ? (
                <Text style={[styles.stepNo, {color: t.accentBright}]}>{step.q} / 6</Text>
              ) : step.skip ? (
                <TouchableOpacity
                  onPress={() => go(step.skip)}
                  accessibilityRole="button"
                  style={[styles.skipBtn, {backgroundColor: t.surfaceMuted}]}>
                  <Text style={[styles.skipText, {color: t.textMuted}]}>Skip questions</Text>
                </TouchableOpacity>
              ) : stepId === 'pricing' ? (
                <TouchableOpacity
                  onPress={tryExitPricing}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  style={[styles.backBtn, {backgroundColor: t.surface, borderColor: t.border}]}>
                  <CloseIcon size={17} color={t.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>
            {renderPreview()}
            {renderStep()}
          </ScrollView>
        </SlideIn>
      </KeyboardAvoidingView>

      <Modal
        visible={offerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOfferOpen(false)}
        supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
        <View style={[styles.veil, {backgroundColor: t.overlay}]}>
          <View style={[styles.offer, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
            <View style={[styles.offerIcon, {backgroundColor: t.glowSoft}]}>
              <GiftIcon size={30} color={t.accent} />
            </View>
            <Text style={[styles.offerBig, {color: t.text}]}>Wait — your scoreboard is already built</Text>
            <Text style={[styles.offerFifty, {color: t.success}]}>50% OFF</Text>
            <Text style={[styles.offerPrice, {color: t.textMuted}]}>
              your first month of Studio — <Text style={styles.strike}>$25</Text>{' '}
              <Text style={[styles.bold, {color: t.text}]}>$12.50</Text>
            </Text>
            <Text style={[styles.offerTimer, {color: t.textMuted}]}>
              Offer expires in{' '}
              <Text style={[styles.bold, {color: t.danger}]}>
                {Math.floor(offerSecs / 60)}:{String(offerSecs % 60).padStart(2, '0')}
              </Text>
            </Text>
            <Button
              variant="solid"
              color={t.success}
              size="lg"
              label="Claim 50% off"
              onPress={() => {
                set('claimed', 'discount');
                setOfferOpen(false);
                go('success');
              }}
              style={styles.offerCta}
            />
            <Button
              variant="ghost"
              size="md"
             
              label="No thanks, I'll pay full price later"
              onPress={() => {
                set('claimed', 'skipped');
                setOfferOpen(false);
                go('success');
              }}
              style={styles.offerCta}
            />
          </View>
        </View>
      </Modal>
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
      {icon}
      <Text style={[styles.optLabel, grid && styles.optGridLabel, {color: t.text}]}>{label}</Text>
      {selected && !grid ? <CheckIcon size={18} color={t.accent} strokeWidth={2.5} /> : null}
    </TouchableOpacity>
  );
}

function ReviewCard({t, who, quote, children}) {
  return (
    <View style={[styles.review, {backgroundColor: t.surface, borderColor: t.border, borderLeftColor: t.gold}]}>
      <View style={styles.reviewTop}>
        <View style={styles.stars}>
          {Array.from({length: 5}).map((_, i) => (
            <StarIcon key={i} size={15} color={t.gold} fill={t.gold} />
          ))}
        </View>
        <Text style={[styles.reviewWho, {color: t.textSubtle}]}>— {who}</Text>
      </View>
      {quote ? (
        <Text style={[styles.reviewText, {color: t.textMuted}]}>
          {quote.map((seg, i) => (
            <Text key={i} style={seg.hl ? [styles.bold, {color: t.gold}] : null}>
              {seg.t}
            </Text>
          ))}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}

// Floating sport glyphs on the transition step (the artifact's bobbing emojis).
const FLOATS = [
  {sport: 'padel', left: '6%', top: 8, delay: 0},
  {sport: 'tennis', left: '68%', top: 0, delay: 500},
  {sport: 'badminton', left: '28%', top: 66, delay: 1000},
  {sport: 'pickleball', left: '56%', top: 82, delay: 1500},
  {sport: 'tabletennis', left: '84%', top: 42, delay: 300},
];

function FloatZone({t}) {
  return (
    <View style={styles.floatZone}>
      {FLOATS.map(f => (
        <Bob key={f.sport} delay={f.delay} style={{left: f.left, top: f.top}}>
          <View style={[styles.floatChip, {backgroundColor: t.surface, borderColor: t.hairline}]}>
            <SportGlyph sport={f.sport} size={24} color={t.accentBright} />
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

function AnalyzingStep({t, onFinish}) {
  const anim = useRef(new Animated.Value(0)).current;
  const [pct, setPct] = useState(0);
  const [ri, setRi] = useState(0);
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
    const rot = setInterval(() => setRi(i => i + 1), 1400);
    return () => {
      done = true;
      anim.removeListener(id);
      a.stop();
      clearInterval(rot);
    };
  }, [anim, onFinish]);

  const review = ROTATING_REVIEWS[ri % ROTATING_REVIEWS.length];
  const half = RING.size / 2;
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
      <ReviewCard t={t} who={review.who}>
        <Text style={[styles.reviewText, {color: t.textMuted}]}>{review.text}</Text>
      </ReviewCard>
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

function friendlyError(e) {
  const m = e?.message || '';
  if (/already exists|already registered|already-in-use/i.test(m)) {
    return 'An account with this email already exists — try logging in instead.';
  }
  if (/invalid.*email/i.test(m)) return "That email address doesn't look right.";
  if (/network|fetch/i.test(m)) return 'Network error — check your connection and try again.';
  return m || 'Something went wrong. Please try again.';
}

function SignupStep({t, user, signInGoogle, signUpEmail, onContinue, headline, subline}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) {
    return (
      <>
        {headline('Your scoreboard is saved')}
        {subline(`You're signed in as ${user.email} — your setup will be waiting on any device.`)}
        <View style={styles.spacer} />
        <Button variant="primary" size="lg" label="Continue" onPress={onContinue} style={styles.cta} />
      </>
    );
  }

  const handleGoogle = async () => {
    setBusy(true);
    try {
      await signInGoogle();
      onContinue();
    } catch (e) {
      if (e?.message !== 'Sign-in cancelled') dialog.alert('Google sign-in failed', friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!email.trim() || !password) {
      dialog.alert('Missing details', 'Enter an email and password to create your account.');
      return;
    }
    if (password.length < 6) {
      dialog.alert('Weak password', 'Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await signUpEmail(email, password);
      if (res?.needsConfirmation) {
        dialog.alert(
          'Confirm your email',
          `We sent a confirmation link to ${res.email}. Confirm any time — let's keep going.`,
        );
      }
      onContinue();
    } catch (e) {
      dialog.alert('Sign up failed', friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {headline('Save your scoreboard')}
      {subline("Your setup is ready — create a free account so it's waiting for you on any device.")}
      <TouchableOpacity
        onPress={handleGoogle}
        disabled={busy}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        style={[styles.googleBtn, {backgroundColor: t.elevated, borderColor: t.border}, busy && styles.dim]}>
        <GoogleGIcon size={20} />
        <Text style={[styles.googleLabel, {color: t.text}]}>Continue with Google</Text>
      </TouchableOpacity>
      <View style={styles.orRow}>
        <View style={[styles.orLine, {backgroundColor: t.border}]} />
        <Text style={[styles.orText, {color: t.textFaint}]}>or</Text>
        <View style={[styles.orLine, {backgroundColor: t.border}]} />
      </View>
      <View style={styles.formCol}>
        <TextField
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TextField value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry />
      </View>
      <Button
        variant="primary"
        size="lg"
        label="Create my account"
        onPress={handleCreate}
        loading={busy}
        style={styles.cta}
      />
      <Button variant="ghost" size="md" label="I'll do this later" onPress={onContinue} style={styles.laterBtn} />
      <Text style={[styles.fineprint, {color: t.textFaint}]}>Free to start · no card needed yet</Text>
    </>
  );
}

function PlanCard({t, plan, billing, recommended, onChoose}) {
  const raw = billing === 'monthly' ? plan.m : plan.a;
  const price = Number.isInteger(raw) ? String(raw) : raw.toFixed(2);
  const note = billing === 'monthly' ? 'Billed monthly · cancel anytime' : `$${plan.ay}/yr billed annually`;
  return (
    <View
      style={[
        styles.plan,
        {backgroundColor: t.surface, borderColor: recommended ? t.success : t.border},
        recommended && {shadowColor: t.success, ...styles.planRec},
      ]}>
      {recommended ? (
        <View style={[styles.planBadge, {backgroundColor: t.success}]}>
          <Text style={styles.planBadgeText}>Recommended for you</Text>
        </View>
      ) : null}
      <Text style={[styles.planName, {color: t.text}]}>{plan.name}</Text>
      <Text style={[styles.planDesc, {color: t.textSubtle}]}>{plan.desc}</Text>
      <Text style={[styles.planPrice, {color: t.text}]}>
        ${price}
        <Text style={[styles.planPer, {color: t.textSubtle}]}> /mo</Text>
      </Text>
      <Text style={[styles.planNote, {color: t.textSubtle}]}>{note}</Text>
      <Button
        variant={recommended ? 'solid' : 'primary'}
        color={recommended ? t.success : undefined}
        size="md"
        label={`Start free trial — ${plan.name}`}
        onPress={onChoose}
        style={styles.planCta}
      />
      <View style={[styles.planFeats, {borderTopColor: t.hairline}]}>
        {plan.feats.map(f => (
          <View key={f} style={styles.planFeat}>
            <CheckIcon size={15} color={t.success} strokeWidth={2.5} />
            <Text style={[styles.planFeatText, {color: t.textMuted}]}>{f}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
