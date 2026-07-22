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

// Ordered step list. `prog` drives the top progress strip (0–100), `q` marks a
// question step ("n / 6" indicator, answer auto-advances), `wide` hides the
// live-preview pane (pricing), `noback` hides the back button, `skip` is the
// step the transition screen's "Skip questions" button jumps to.
export const STEPS = [
  {id: 'intro1', prog: 8},
  {id: 'intro2', prog: 16},
  {id: 'intro3', prog: 24},
  {id: 'transition', prog: 28, skip: 'overlay'},
  {id: 'q-sport', prog: 34, q: 1},
  {id: 'q-audience', prog: 40, q: 2},
  {id: 'review1', prog: 44},
  {id: 'q-experience', prog: 50, q: 3},
  {id: 'q-frequency', prog: 56, q: 4},
  {id: 'review2', prog: 60},
  {id: 'q-struggle', prog: 66, q: 5},
  {id: 'q-goal', prog: 72, q: 6},
  {id: 'goal-proof', prog: 76, chart: 'goal'},
  // `transient`: an auto-advancing step — back navigation skips over it so the
  // user is never dropped back into a screen that immediately pushes them on.
  {id: 'analyzing', prog: 80, noback: true, transient: true},
  {id: 'news', prog: 82},
  {id: 'news-bad', prog: 84, chart: 'bad'},
  {id: 'news-good', prog: 86, chart: 'good'},
  {id: 'overlay', prog: 90},
  {id: 'customize', prog: 94},
  {id: 'signup', prog: 96},
  {id: 'promise', prog: 98},
  {id: 'pricing', prog: 100, wide: true, noback: true},
  {id: 'success', prog: 100, noback: true},
];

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

export const PLANS = [
  {
    key: 'hobby',
    name: 'Hobby',
    desc: 'Get started with the essentials',
    m: 9,
    a: 7.5,
    ay: 90,
    feats: [
      'Up to 2 draft scoreboards',
      '1 concurrent live stream',
      'Up to 5 teams & 5 crests',
      '10 MB media storage',
      'Curated overlay set per sport',
    ],
  },
  {
    key: 'studio',
    name: 'Studio',
    desc: 'For the committed streamer',
    m: 25,
    a: 10,
    ay: 120,
    feats: [
      'Unlimited scoreboards',
      '2 concurrent live streams',
      'Up to 20 teams & 20 crests',
      'All 45+ overlays unlocked',
      'Live preview screen',
      'API access',
    ],
  },
  {
    key: 'pro',
    name: 'Professional',
    desc: 'For production crews and studios',
    m: 149,
    a: 99.9,
    ay: 1199,
    feats: [
      '10 concurrent live streams',
      'Unlimited teams & crests',
      'Unlimited media storage',
      'Invite teammates (org)',
      'API access',
      'Priority support',
    ],
  },
];
