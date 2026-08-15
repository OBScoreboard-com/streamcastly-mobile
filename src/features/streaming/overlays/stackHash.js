import {getCatalogItem} from '../../../components/overlays/catalog';

/**
 * Build a compact string that changes exactly when the composited overlay frame
 * would change — fed to useStackCapture to skip no-op re-captures.
 *
 * Includes the stack structure (order, visibility, position, theme, fields) plus
 * the live score/serve and team names. The 1 Hz `tick` and `triggers` are folded
 * in only when the stack actually contains a timed/cycling/triggered layer, so a
 * pure-scoreboard stack doesn't re-capture every second.
 */
/**
 * True when any layer in the stack renders differently over time (countdowns,
 * cycling tickers, triggered graphics, live-clock boards, marquees). Pure
 * scoreboard stacks return false — callers can then skip the 1 Hz tick
 * machinery entirely (no per-second re-render, no per-second re-capture).
 */
/**
 * Does this stack render a SCORE anywhere?
 *
 * A stream can be sport-typed and still carry only lower thirds, a sponsor bug
 * or a title card. Nothing in that stack shows a score, so the live screen's
 * point buttons, undo/redo, critical-point badge and manual notice would all
 * drive a number the broadcast never displays.
 *
 * Presence, not visibility: a board toggled off for a moment is still the
 * board this match is being scored on, and pulling the controls away mid-toggle
 * would be worse than leaving them.
 */
export function stackHasScoreboard(stack = []) {
  return Array.isArray(stack) && stack.some(o => o?.category === 'scoreboard');
}

export function stackHasDynamicLayers(stack = []) {
  return stack.some(o => {
    const item = getCatalogItem(o.catalogId);
    return (
      item &&
      (item.behaviour === 'timed' ||
        item.behaviour === 'cycling' ||
        item.behaviour === 'triggered' ||
        item.liveClock ||
        item.marquee)
    );
  });
}

export function overlayStackHash(stack = [], ctx = {}) {
  // `position` is either an anchor string or a dragged {x, y}, so stringify it
  // rather than interpolating (an object would flatten to '[object Object]' and
  // every drag would look identical to the capture cache).
  const struct = stack
    .map(
      o =>
        `${o.instanceId}:${o.visible ? 1 : 0}:${JSON.stringify(o.position)}:${
          o.scale ?? 1
          // `placements` is where every editor writes now — one {position,
          // scale} per orientation (overlayPosition#placementOf). The top-level
          // pair above is only the legacy fallback, so hashing it alone would
          // make every drag and every resize look like a no-op to the capture
          // cache and none of them would reach the burned frame.
        }:${JSON.stringify(o.placements || null)}:${o.theme || ''}:${
          o.catalogId
        }:${JSON.stringify(o.fields || {})}:${JSON.stringify(o.customColors || {})}`,
    )
    .join('|');

  const {display = {}, score = {}, teamA = '', teamB = '', isCourtSwapped} = ctx;
  // The on-air banner is part of the composited frame, so a change to it has to
  // invalidate the capture — otherwise the notice never reaches the stream.
  const noticeStr = `${ctx.showNotice ? 1 : 0}/${ctx.notice || ''}`;
  const scoreStr = `${display.pointsA ?? ''}/${display.pointsB ?? ''}/${
    score.gamesA ?? ''
  }/${score.gamesB ?? ''}/${score.setsA ?? ''}/${score.setsB ?? ''}/${
    score.servingTeam || ''
  }`;

  const dynamic = stackHasDynamicLayers(stack);
  // liveClock boards advance a match clock every second; fold the clock in so
  // the capture re-fires each second even though the score itself didn't change.
  const tickStr = dynamic ? `${ctx.tick || 0}/${ctx.clock || ''}` : '';
  const trigStr =
    dynamic && ctx.triggers
      ? Object.keys(ctx.triggers)
          .filter(k => ctx.triggers[k])
          .sort()
          .join(',')
      : '';

  return `${struct}#${teamA}/${teamB}#${scoreStr}#${isCourtSwapped ? 1 : 0}#${noticeStr}#${tickStr}#${trigStr}`;
}
