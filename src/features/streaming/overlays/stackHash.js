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
  const struct = stack
    .map(
      o =>
        `${o.instanceId}:${o.visible ? 1 : 0}:${o.position}:${o.theme || ''}:${
          o.catalogId
        }:${JSON.stringify(o.fields || {})}`,
    )
    .join('|');

  const {display = {}, score = {}, teamA = '', teamB = '', isCourtSwapped} = ctx;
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

  return `${struct}#${teamA}/${teamB}#${scoreStr}#${isCourtSwapped ? 1 : 0}#${tickStr}#${trigStr}`;
}
