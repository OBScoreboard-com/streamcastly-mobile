import React from 'react';
import {Image as SvgImage, Text as SvgText} from 'react-native-svg';

/**
 * Shared pieces for the scoreboards ported from the web (lib/_svgs/*.tsx).
 *
 * Each board keeps its own geometry and colour slots — those are what make it
 * that board — but the handful of behaviours every one of them needs live here
 * so they cannot drift apart from board to board.
 */

/**
 * The two engines label the same point differently: the web's tennis engine
 * stores `0 | 15 | 30 | 40 | 'AD'`, while this app's `displayPoints` returns
 * `'Deuce'` and `'Ad'`. These boards size their points cell for two or three
 * characters, so "Deuce" would run out of the column — and the web shows 40-40
 * at deuce anyway. Normalising here keeps the boards reading exactly like the
 * web without changing what the rest of the app displays.
 */
export function toWebPointLabel(value) {
  const v = String(value ?? '');
  if (v.toLowerCase() === 'deuce') return '40';
  if (v.toLowerCase() === 'ad') return 'AD';
  return v;
}

const URL_RE = /^(https?:|file:|data:)/;

/**
 * A team's crest slot. The web always draws an `<image>`; mobile teams may
 * carry either an uploaded logo (a URL) or an emoji flag, so an emoji renders
 * as centred text in the same box rather than being dropped.
 */
export function Crest({mark, x, y, size, emojiScale = 0.82}) {
  if (!mark) return null;
  if (typeof mark === 'string' && URL_RE.test(mark)) {
    return (
      <SvgImage
        x={x}
        y={y}
        width={size}
        height={size}
        href={{uri: mark}}
        preserveAspectRatio="xMidYMid meet"
      />
    );
  }
  return (
    <SvgText
      x={x + size / 2}
      y={y + size * 0.78}
      fontSize={size * emojiScale}
      textAnchor="middle">
      {mark}
    </SvgText>
  );
}

/**
 * The props every ported board accepts. Supplied by the compositor's
 * `buildScoreboardProps`, so a board only has to destructure what it draws.
 */
export const BOARD_DEFAULTS = {
  teamA: 'Player A',
  teamB: 'Player B',
  pointsA: '0',
  pointsB: '0',
  gamesA: 0,
  gamesB: 0,
  setsA: 0,
  setsB: 0,
  servingTeam: null,
  flagA: null,
  flagB: null,
  logoA: null,
  logoB: null,
  notice: '',
  showNotice: false,
  colors: null,
  width: 480,
  animated: true,
};

/** Merge per-instance colour overrides onto a board's defaults. */
export function mergeColors(defaults, colors) {
  return colors ? {...defaults, ...colors} : defaults;
}
