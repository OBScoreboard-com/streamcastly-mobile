// Quiz-funnel onboarding content — ported from the client's
// "OBScoreboard — New Onboarding Concept" artifact and adapted to this app:
// sports come from the real scoring registry, icons are SVG (no emoji), and
// copy that referenced desktop OBS workflows now matches the mobile product.
import {
  MegaphoneIcon,
  TeamsIcon,
  TrophyIcon,
  GlobeIcon,
  TvIcon,
  SlidersIcon,
  ClapperboardIcon,
  SparklesIcon,
  CalendarIcon,
  CalendarDaysIcon,
  EyeIcon,
  VideoIcon,
  EditIcon,
  WrenchIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  ZapIcon,
  HeartIcon,
} from '../../components/ui';

// The funnel's chapters, in order. These drive the segmented progress bar:
// one segment each, the current one filling as you move through its steps.
// A single 0–100 strip across 22 steps crawled and told the user nothing;
// chapters give the funnel a visible shape ("I'm in the questions, there are
// three parts left") and each segment completing is its own small reward.
export const CHAPTERS = ['intro', 'questions', 'insight', 'design', 'account'];

// Ordered step list. `ch` is the chapter the step belongs to, `q` marks a
// question step (answer auto-advances), `wide` hides the live-preview pane,
// `noback` hides the back button, `skip` is the step the transition screen's
// "Skip questions" button jumps to.
export const STEPS = [
  {id: 'intro1', ch: 'intro'},
  {id: 'intro2', ch: 'intro'},
  {id: 'intro3', ch: 'intro'},
  {id: 'transition', ch: 'intro', skip: 'overlay'},
  // The FIRST question is the same one the in-app creator asks: sports match
  // or general live stream. Everything after branches off it — a general
  // stream never sees the sport question (or any other sports-only step).
  // `q` is a flag, not a number: the shown "Question n of m" is computed from
  // the questions the user will actually see for their answers.
  {id: 'q-type', ch: 'questions', q: true},
  {id: 'q-sport', ch: 'questions', q: true},
  {id: 'q-audience', ch: 'questions', q: true},
  {id: 'review1', ch: 'questions'},
  {id: 'q-experience', ch: 'questions', q: true},
  {id: 'q-frequency', ch: 'questions', q: true},
  {id: 'review2', ch: 'questions'},
  {id: 'q-struggle', ch: 'questions', q: true},
  {id: 'q-goal', ch: 'questions', q: true},
  {id: 'goal-proof', ch: 'questions', chart: 'goal'},
  // `transient`: an auto-advancing step — back navigation skips over it so the
  // user is never dropped back into a screen that immediately pushes them on.
  {id: 'analyzing', ch: 'insight', noback: true, transient: true},
  {id: 'news', ch: 'insight'},
  {id: 'news-bad', ch: 'insight', chart: 'bad'},
  {id: 'news-good', ch: 'insight', chart: 'good'},
  {id: 'overlay', ch: 'design'},
  {id: 'customize', ch: 'design'},
  // Full stream setup — the same overlay-stack editor, sport-driven scoring
  // rules, naming, destination and quality settings the in-app stream setup
  // uses, so the funnel builds a real, complete stream (materialised into the
  // account at signup).
  {id: 'studio', ch: 'design'},
  {id: 'scoring', ch: 'design'},
  {id: 'details', ch: 'design'},
  {id: 'destination', ch: 'design'},
  {id: 'quality', ch: 'design'},
  {id: 'signup', ch: 'account'},
  {id: 'promise', ch: 'account'},
  {id: 'success', ch: 'account', noback: true},
];

// How far through the funnel a step sits, as {chapter index, 0–1 fill within
// that chapter}. Derived from STEPS so adding a step never needs a hand-tuned
// percentage kept in sync by hand.
export function chapterProgress(stepId) {
  const step = STEPS.find(s => s.id === stepId);
  if (!step) return {index: 0, fill: 0};
  const index = CHAPTERS.indexOf(step.ch);
  const within = STEPS.filter(s => s.ch === step.ch);
  const at = within.findIndex(s => s.id === stepId);
  return {index, fill: (at + 1) / within.length};
}

export const QUESTIONS = {
  audience: {
    title: "Who's watching your streams?",
    layout: 'list',
    options: [
      {v: 'club', label: "My club's supporters", Icon: MegaphoneIcon},
      {v: 'family', label: 'Parents & families', Icon: TeamsIcon},
      {v: 'league', label: 'Local league fans', Icon: TrophyIcon},
      {v: 'online', label: 'My online audience', Icon: GlobeIcon},
      {v: 'venue', label: 'A big screen at the venue', Icon: TvIcon},
    ],
  },
  experience: {
    title: 'Have you live-streamed before?',
    sub: 'This helps us customise your setup guide.',
    layout: 'list',
    options: [
      {v: 'regular', label: 'Yes — I stream regularly', Icon: SlidersIcon},
      {v: 'some', label: "I've tried a few times", Icon: ClapperboardIcon},
      {v: 'new', label: "Never — I'm brand new", Icon: SparklesIcon},
    ],
  },
  frequency: {
    title: 'How often will you go live?',
    layout: 'list',
    options: [
      {v: 'weekly', label: 'Every week', Icon: CalendarIcon},
      {v: 'monthly', label: 'A few times a month', Icon: CalendarDaysIcon},
      {v: 'events', label: 'Big events only', Icon: TrophyIcon},
      {v: 'exploring', label: 'Just exploring for now', Icon: EyeIcon},
    ],
  },
  struggle: {
    title: "What's the hardest part of streaming for you?",
    layout: 'grid',
    options: [
      {v: 'pro', label: 'Making it look professional', Icon: VideoIcon},
      {v: 'manual', label: 'Updating scores by hand', Icon: EditIcon},
      {v: 'tech', label: 'Tech setup eats my time', Icon: WrenchIcon},
      {v: 'engage', label: 'Keeping viewers watching', Icon: TrendingDownIcon},
    ],
  },
  goal: {
    title: "What's your #1 goal with Stream Castly?",
    layout: 'grid',
    options: [
      {v: 'pro', label: 'Broadcast-quality streams', Icon: TrophyIcon},
      {v: 'engage', label: 'Keep viewers watching longer', Icon: TrendingUpIcon},
      {v: 'fast', label: 'Go live faster, stress less', Icon: ZapIcon},
      {v: 'image', label: 'A pro image for my club', Icon: HeartIcon},
    ],
  },
};

// Quotes are arrays of segments so the highlighted phrase can be tinted.
export const REVIEWS = {
  review1: {
    headline: '"It\'s like having a TV graphics truck!"',
    who: 'courtside_kev',
    quote: [
      {t: 'I stream local matches with one phone. Since adding Stream Castly, '},
      {t: 'people genuinely ask which company produces our games.', hl: true},
      {t: " It's just me! Setup took minutes and now every stream looks pro."},
    ],
  },
  review2: {
    headline: '"Our club went live in one weekend"',
    who: 'gaelicstreams',
    quote: [
      {t: 'Set it up Friday, streamed Saturday, '},
      {t: 'the club chairman texted me Sunday. Unreal.', hl: true},
      {t: ' Scoring from the sideline on my phone means no laptop at all.'},
    ],
  },
};

export const GOAL_STORIES = {
  pro: {
    who: 'Dara · padel club streamer',
    quote: [
      {t: 'Our club final stream '},
      {t: 'looked like national TV.', hl: true},
      {t: ' Sponsors noticed the very first weekend.'},
    ],
  },
  engage: {
    who: 'Marta · badminton coach',
    quote: [
      {t: 'Viewers used to spam "what\'s the score?" in chat. Now '},
      {t: 'they stay for entire matches.', hl: true},
    ],
  },
  fast: {
    who: 'Liam · one-man crew',
    quote: [
      {t: 'I set up courtside ten minutes before first serve. '},
      {t: "One tap and we're live.", hl: true},
    ],
  },
  image: {
    who: 'Dan · academy coach',
    quote: [
      {t: 'Parents share our streams every single week now. '},
      {t: 'The club looks massive.', hl: true},
    ],
  },
};

export const ROTATING_REVIEWS = [
  {who: 'joyflow', text: 'This app has given me so much clarity on stream days. Everything is one tap.'},
  {who: 'midcourt_mia', text: 'My scorer sits in the stand with a phone while I film. Game changer.'},
  {who: 'sundaystreams', text: 'Started on the free plan, upgraded after the first weekend. Worth every cent.'},
];

export const STRUGGLE_BAD = {
  pro: 'Streams without broadcast graphics lose credibility in the first 30 seconds.',
  manual: 'Editing score graphics by hand costs 2+ hours every single match day.',
  tech: 'Most streamers quit at the tech setup — before anyone ever sees their stream.',
  engage: "When the score isn't on screen, casual viewers drop off and don't come back.",
};

export const FREQ_MATH = {
  weekly: "Streaming weekly, that's 50+ matches a year going out under-produced.",
  monthly: "That's 20+ matches a year going out under-produced.",
  events: 'And on big event days, every viewer counts double.',
  exploring: 'And first impressions decide whether people watch match two.',
};

