/**
 * Match notices — the banner the overlays put ON AIR.
 *
 * The web keeps `notice` + `showNotice` in its store: the engines write them
 * ("Tiebreak", "Breakpoint", "Golden Point", "Match Over") and the sport
 * remotes let the operator push "Tiebreak" or "Match Point" by hand. Every
 * scoreboard renders a banner while `showNotice` is set.
 *
 * Mobile had the raw material — `getCriticalPoint` already looks a point ahead,
 * and every ported board draws a notice band — but nothing connected the two,
 * so the banner never appeared and the critical-point badge stayed
 * operator-only. This module is that connection, kept pure so the rules are
 * testable without a running match.
 *
 * The strings are the WEB'S, verbatim, so a stream looks the same on both.
 */

/**
 * The two sports SPELL IT DIFFERENTLY on the web, and that is not an oversight
 * on their side: padel's engine emits 'Breakpoint' (one word) while the tennis
 * rewrite deliberately moved to 'Break Point' to match the wording its remote's
 * manual button already used. Nothing branches on the string, but it goes ON
 * AIR, so mobile has to pick per sport rather than settle on one.
 */
const BREAK_POINT = 'Breakpoint';
const BREAK_POINT_SPACED = 'Break Point';

/** The break-point wording a sport uses on the web. */
export function breakPointLabel(sport) {
  return sport === 'tennis' ? BREAK_POINT_SPACED : BREAK_POINT;
}

/**
 * The notice a match state implies, or null when there is nothing to announce.
 *
 * Priority is most-final-first: a decided match outranks a match point, which
 * outranks a set point, and so on. Without that ordering the last point of a
 * match would announce "Match Point" after it had already been won.
 *
 * `isRally` picks the web's wording for the middle tier — badminton and friends
 * play games where tennis plays sets.
 *
 * `starDeuce` is the star-point mode's deuce ordinal (1 or 2, see
 * padel.starDeuceOrdinal). It sits BELOW the point-type tiers: a deuce that is
 * also match point announces the match point, which is the more urgent fact,
 * and the deciding third deuce announces "Star Point" through criticalPoint.
 */
export function deriveNotice({
  matchOver,
  criticalPoint,
  inTiebreak,
  isRally = false,
  starDeuce = null,
  sport = null,
} = {}) {
  if (matchOver) return 'Match Over';

  switch (criticalPoint?.type) {
    case 'matchPoint':
      return 'Match Point';
    case 'setPoint':
      return isRally ? 'Game Point' : 'Set Point';
    case 'goldenPoint':
      return 'Golden Point';
    case 'starPoint':
      return 'Star Point';
    case 'breakPoint':
      // A tiebreak has no serve to break, and the engine stops reporting break
      // points there anyway — this guard just makes the intent explicit.
      return inTiebreak ? 'Tiebreak' : breakPointLabel(sport);
    default:
      break;
  }

  // Star-point mode counts its deuces out loud, exactly as the web does.
  if (starDeuce === 1 || starDeuce === 2) return `Deuce ${starDeuce}`;

  // No critical point, but a tiebreak is still worth announcing.
  return inTiebreak ? 'Tiebreak' : null;
}

/**
 * What the overlays should actually show.
 *
 * A manual notice always wins and never expires — that mirrors the web, where
 * the remote's Tiebreak / Match Point buttons latch until the operator clears
 * them. `muted` is the operator's "don't put anything on air" switch, which the
 * web achieves by simply leaving showNotice off.
 *
 * Returns `{notice, showNotice}` ready to spread into the render context.
 */
export function resolveNotice({manual, auto, muted = false} = {}) {
  if (muted) return {notice: '', showNotice: false};
  const text = (manual ?? auto) || '';
  return {notice: text, showNotice: !!text};
}

/**
 * The notices the operator can push by hand (web parity: the sport remotes).
 * Tennis's remote spells its break point with a space, so the list is per sport.
 */
export function manualNotices(sport) {
  return ['Tiebreak', 'Set Point', 'Match Point', breakPointLabel(sport), 'Match Over'];
}

/** Padel's list, kept as a constant for callers that have no sport to hand. */
export const MANUAL_NOTICES = manualNotices(null);
