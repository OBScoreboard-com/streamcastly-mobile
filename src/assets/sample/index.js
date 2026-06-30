/**
 * Centralized sample-media registry.
 *
 * Bundled, intentional placeholder assets so every overlay looks broadcast-
 * complete the instant it's added — before the user picks any real media. The
 * fallback rule everywhere: effective value = user's custom media ?? the sample
 * here. Removing custom media reverts to these.
 *
 * Flags are EMOJI (FlagMark renders them natively via <SvgText>, no binary asset
 * needed, and they read instantly). Crests / players / sponsors / tournaments
 * are tiny react-native-svg components (vector, crisp, no raster files). The
 * court is the one real raster we already ship.
 *
 *   assets/sample/
 *     index.js          ← this registry
 *     SampleCrest.js  SamplePlayer.js  SampleSponsor.js  SampleTournament.js
 *   assets/images/padel-court-grass.jpg  ← reused as the sample court
 */
import SampleCrest from './SampleCrest';
import SamplePlayer from './SamplePlayer';
import SampleSponsor from './SampleSponsor';
import SampleTournament from './SampleTournament';

export {SampleCrest, SamplePlayer, SampleSponsor, SampleTournament};

// Realistic badminton nations (per the broadcast-operator brief). Emoji flags.
export const SAMPLE_FLAGS = {
  india: '🇮🇳',
  indonesia: '🇮🇩',
  china: '🇨🇳',
  malaysia: '🇲🇾',
  japan: '🇯🇵',
  denmark: '🇩🇰',
  thailand: '🇹🇭',
};

// Stable per-side defaults so Team A is consistently India and Team B Indonesia
// across every overlay until the user changes them (the consistency rule).
export const SAMPLE_FLAG_A = SAMPLE_FLAGS.india;
export const SAMPLE_FLAG_B = SAMPLE_FLAGS.indonesia;

export function sampleFlag(side) {
  return side === 'B' ? SAMPLE_FLAG_B : SAMPLE_FLAG_A;
}

// Sample team / player / tournament text so name slots are never blank.
export const SAMPLE_TEAM_A = 'India';
export const SAMPLE_TEAM_B = 'Indonesia';
export const SAMPLE_PLAYER = 'P. V. Sindhu';
export const SAMPLE_COUNTRY = 'India';
export const SAMPLE_RANKING = 'WR #7';
export const SAMPLE_TOURNAMENT = 'World Tour Finals';
export const SAMPLE_VENUE = 'Istora Senayan, Jakarta';
export const SAMPLE_DATETIME = 'Today · 7:30 PM';

// Sample sponsor wordmarks (rendered by SampleSponsor when no logo is picked).
export const SAMPLE_SPONSORS = ['Yonex', 'Victor', 'Li-Ning', 'BWF'];
export function sampleSponsor(i = 0) {
  return SAMPLE_SPONSORS[i % SAMPLE_SPONSORS.length];
}

// The one real raster sample we ship — a court image for camera/feed frames.
export const sampleCourt = require('../images/padel-court-grass.jpg');

// Convenience: resolve a context kind → a sample text label (for slots that
// take text, not a component).
export const SAMPLE_TEXT = {
  teamA: SAMPLE_TEAM_A,
  teamB: SAMPLE_TEAM_B,
  player: SAMPLE_PLAYER,
  country: SAMPLE_COUNTRY,
  ranking: SAMPLE_RANKING,
  tournament: SAMPLE_TOURNAMENT,
  venue: SAMPLE_VENUE,
  datetime: SAMPLE_DATETIME,
};
