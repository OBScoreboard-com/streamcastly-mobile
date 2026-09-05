import React, {forwardRef, memo, useMemo} from 'react';
import {View, StyleSheet} from 'react-native';
import {
  getCatalogItem,
  overlayTeamNames,
  resolveOverlayFields,
} from '../../../components/overlays/catalog';
import {resolveOverlayColors} from '../../../components/overlays/overlayColors';
import {ORIENTATION, frameHeight} from '../orientation';
import {clampFreePosition, isFreePosition, placementOf} from '../overlayPosition';
import OverlayBoundary from '../../../components/overlays/OverlayBoundary';
import {getPlaceholderCrest} from '../../../assets/placeholder-crests';

/**
 * OverlayStackCanvas — composites a whole overlay STACK into one 16:9 frame so
 * the existing capture pipeline (ViewShot -> updateOverlay) can burn the entire
 * stack into the stream as a single full-frame PNG (see
 * docs/streams-redesign.md §3). This generalises the single-scoreboard and the
 * CommonOverlayLayer render paths into one.
 *
 * Because the canvas is a full 16:9 frame matching the encoded video aspect,
 * each layer is positioned WITHIN the frame (flex alignment), and native simply
 * composites the frame edge-to-edge — no per-layer native anchoring needed.
 *
 * Layer order is z-order with index 0 = front; we render reversed so index 0
 * paints last (on top).
 *
 * Props:
 *   stack    [{ instanceId, catalogId, category, position, theme, visible, fields }]
 *   width    frame width (height derived 16:9)
 *   context  shared render context:
 *     scoreboard data: board, display, score, teamA, teamB, flagA, flagB,
 *                      seedA, seedB, sponsors, isCourtSwapped
 *     graphics data:   tick, triggers
 *   animated whether overlay components animate (false for the captured copy)
 */
/**
 * The render context for an OFF-AIR copy of a stack — the Preview page and the
 * Go Live viewfinder.
 *
 * Triggered graphics (the ones that only appear once fired during a broadcast)
 * render nothing without a trigger, so a title card would be invisible in every
 * preview and an operator would have no way to place it or to see that they had
 * added it. Fire them all: none of this reaches the encoder, which builds its
 * own context from the live match.
 *
 * KEYED ON THE SET OF CATALOG IDS, not on the stack. Every drag commits a new
 * stack array, and hanging the context off that would hand each layer a fresh
 * one on every gesture — a re-render of every graphic in the frame, mid-drag.
 *
 * Shared so the two previews cannot drift: what the Preview page shows and what
 * the viewfinder shows have to be the same claim about what is going out.
 */
export function usePreviewContext(context, stack) {
  const triggerKey = useMemo(
    () => [...new Set(stack.map(o => o.catalogId))].sort().join(','),
    [stack],
  );
  return useMemo(
    () => ({
      ...context,
      tick: 0,
      triggers: Object.fromEntries(
        triggerKey.split(',').filter(Boolean).map(id => [id, true]),
      ),
    }),
    [context, triggerKey],
  );
}

const OverlayStackCanvas = memo(forwardRef(function OverlayStackCanvas(
  {
    stack = [],
    width = 960,
    context = {},
    animated = false,
    fillParent = false,
    orientation = ORIENTATION.LANDSCAPE,
  },
  ref,
) {
  // The frame's aspect MUST equal the encoded video's. Native burns this canvas
  // in edge-to-edge; a 16:9 canvas over a 9:16 encode composites stretched.
  const height = frameHeight(width, orientation);
  const pad = framePadding(width, height);
  const frameStyle = fillParent ? StyleSheet.absoluteFill : {width, height};

  // index 0 = front -> render reversed so it paints on top.
  const ordered = stack.filter(o => o.visible).reverse();

  return (
    <View ref={ref} collapsable={false} style={[styles.frame, frameStyle]}>
      {ordered.map(inst => {
        const item = getCatalogItem(inst.catalogId);
        if (!item) return null;
        const node = renderOverlayInstance(item, inst, context, width, animated, orientation);
        if (!node) return null;
        // Three placement modes, most specific first:
        //  1. the instance was DRAGGED  -> absolute {x, y} fraction of the frame
        //  2. the item declares a fixed `layout` (coordinated sets like the
        //     Watch-Along overlays, which arrange into one broadcast layout
        //     instead of stacking on a shared anchor)
        //  3. otherwise the named anchor, flex-aligned — which is what keeps a
        //     bar hugging the frame edge whatever height its art works out to.
        // WHERE it sits is per-orientation (overlayPosition#placementOf): a
        // fraction of a 9:16 frame is a different place in a 16:9 one, so each
        // shape carries its own arrangement and this canvas asks for the one
        // belonging to the frame it is drawing.
        const {position} = placementOf(inst, orientation, item);
        const free = isFreePosition(position) ? clampFreePosition(position) : null;
        const wrapStyle = free
          ? {position: 'absolute', left: `${free.x * 100}%`, top: `${free.y * 100}%`}
          : item.layout
          ? {
              position: 'absolute',
              left: `${item.layout.x * 100}%`,
              top: `${item.layout.y * 100}%`,
            }
          : [StyleSheet.absoluteFill, placeStyle(position, item.full, pad)];
        return (
          <View key={inst.instanceId} style={wrapStyle} pointerEvents="none">
            <OverlayBoundary>{node}</OverlayBoundary>
          </View>
        );
      })}
    </View>
  );
}));

OverlayStackCanvas.displayName = 'OverlayStackCanvas';

// ── placement ───────────────────────────────────────────────────────────────
//
// EXPORTED, because the placement editor (OverlayPlacementEditor) has to lay a
// layer out exactly as this canvas does or the drag-and-pinch preview would be
// showing the operator something the burned frame will not reproduce. Anything
// here that changes has to change for both, which is why there is one copy.
//
// Pad off the SHORT edge so the inset looks the same in both orientations — 3%
// of a portrait frame's height would be a far bigger gap than 3% of its width,
// and the boards would sit noticeably lower than they do landscape.
export function framePadding(width, height) {
  return Math.round(Math.min(width, height) * 0.03);
}

// Unifies the 6-point anchors (overlayPosition.js) with the common-overlay
// anchors (center / bottom / top). Full-bleed items ignore position and centre.
const ALIGN = {
  'top-left': {ai: 'flex-start', jc: 'flex-start'},
  'top-center': {ai: 'center', jc: 'flex-start'},
  'top-right': {ai: 'flex-end', jc: 'flex-start'},
  'bottom-left': {ai: 'flex-start', jc: 'flex-end'},
  'bottom-center': {ai: 'center', jc: 'flex-end'},
  'bottom-right': {ai: 'flex-end', jc: 'flex-end'},
  center: {ai: 'center', jc: 'center'},
  top: {ai: 'center', jc: 'flex-start'},
  bottom: {ai: 'center', jc: 'flex-end'},
};

export function placeStyle(position, full, pad) {
  if (full) return {alignItems: 'center', justifyContent: 'center'};
  const a = ALIGN[position] || ALIGN['bottom-left'];
  return {alignItems: a.ai, justifyContent: a.jc, padding: pad};
}

// ── per-instance rendering ───────────────────────────────────────────────────
function fmtClock(total) {
  const s = Math.max(0, Math.floor(total));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// widthFrac is authored against a 16:9 frame. A portrait frame is 9 units wide
// where landscape is 16, so the SAME fraction renders a board ~44% narrower —
// legible on a desktop player, not on a phone. Rescaling by 16/9 keeps a board
// the same physical width relative to the video's long edge, which is what the
// eye actually compares. Capped just under full-bleed so the frame padding and
// the board's own shadow don't get clipped at the edges.
const PORTRAIT_WIDTH_SCALE = 16 / 9;
const PORTRAIT_WIDTH_MAX = 0.94;

function scaleFrac(frac, orientation) {
  if (orientation !== ORIENTATION.PORTRAIT) return frac;
  return Math.min(PORTRAIT_WIDTH_MAX, frac * PORTRAIT_WIDTH_SCALE);
}

export function renderOverlayInstance(item, inst, ctx, frameWidth, animated, orientation) {
  const Comp = item.component;
  const frac = item.layout ? item.layout.w : item.widthFrac || 0.4;
  // Per-instance scale multiplies the catalog width, so resizing a layer works
  // the same whether it sits on an anchor or has been dragged — and like the
  // position it belongs to ONE orientation, since the same multiple of a
  // portrait frame's width is a different size in a landscape one.
  const w = Math.round(
    frameWidth * scaleFrac(frac, orientation) * placementOf(inst, orientation, item).scale,
  );
  // Merged defaults + the user's per-instance overrides, or null when the
  // overlay exposes no colour slots at all.
  const colors = resolveOverlayColors(item, inst);

  if (item.category === 'scoreboard') {
    return <Comp {...buildScoreboardProps(item, inst, ctx, w, animated)} colors={colors} />;
  }

  // Common graphic — mirror CommonOverlayLayer's config -> props mapping.
  // Fields resolve through the catalog so the ones bound to the match (a title
  // card's "A VS B", a fullscreen card's per-side names) follow the live teams
  // instead of rendering the extraction's placeholder forever.
  const resolvedFields = resolveOverlayFields(item, inst, {
    teamA: ctx.teamA,
    teamB: ctx.teamB,
  });

  const props = {
    ...resolvedFields,
    theme: inst.theme,
    colors,
    width: w,
    animated,
    fullBleed: item.full,
  };
  // Crests for the title cards and matchup lower thirds. Their arts carry two
  // crest slots (see WebOverlay.setCrest) which nothing was filling, so the
  // slot rendered empty while the web showed the team badge. A per-overlay
  // image field still wins, so an operator can pin a specific crest.
  if (item.hasCrests) {
    // Undefined (not '' or null) means "not set", which the art fills with the
    // sport placeholder — the web's resolveCrest semantics. A per-overlay image
    // field still wins so an operator can pin a specific crest.
    props.crestA = resolvedFields.crestAOverride || ctx.logoA || ctx.flagA || undefined;
    props.crestB = resolvedFields.crestBOverride || ctx.logoB || ctx.flagB || undefined;
    props.gameType = ctx.sport;
  }
  // Marquee tickers scroll by `tick` on the burned copy (animated=false).
  // `marqueeFields` names the web-art text slots that scroll; the hand-written
  // tickers ignore it and scroll their single message by tick alone.
  if (item.marquee) {
    props.tick = ctx.tick || 0;
    if (item.marqueeFields) props.marqueeFields = item.marqueeFields;
  }
  // Live-clock graphics (match timer) read the shared match clock.
  if (item.liveClock && ctx.clock != null) props.clock = ctx.clock;
  if (item.behaviour === 'timed') {
    const remaining = (Number(resolvedFields.countdownSeconds) || 0) - (ctx.tick || 0);
    if (remaining <= 0) return null; // countdown finished -> drop it
    props.time = fmtClock(remaining);
  } else if (item.behaviour === 'cycling') {
    const lines = String(resolvedFields.messages || '')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);
    if (lines.length) props.message = lines[Math.floor((ctx.tick || 0) / 4) % lines.length];
  } else if (item.behaviour === 'triggered') {
    if (!ctx.triggers || !ctx.triggers[inst.catalogId]) return null;
  }
  return <Comp {...props} />;
}

function buildScoreboardProps(item, inst, ctx, width, animated) {
  const {
    board,
    display = {},
    score = {},
    teamA,
    teamB,
    flagA = null,
    flagB = null,
    seedA = null,
    seedB = null,
    teamAColor = null,
    teamBColor = null,
    logoA = null,
    logoB = null,
    sponsors = [],
    isCourtSwapped = false,
    clock = null,
    // The on-air banner (Tiebreak / Match Point / Match Over). Every ported
    // web board draws one; nothing fed them before the notice pipeline.
    notice = '',
    showNotice = false,
  } = ctx;

  const resolvedFields = {};
  for (const f of item.fields || []) {
    resolvedFields[f.key] = inst.fields && inst.fields[f.key] !== undefined ? inst.fields[f.key] : f.default;
  }
  // Per-layer crest/flag from the Media Library wins over the stream's, then
  // the sport placeholder — same precedence the web arts use for hasCrests.
  const overA = resolvedFields.crestAOverride || '';
  const overB = resolvedFields.crestBOverride || '';

  // Never-empty rule, matching the web: a board with no crest set falls back to
  // the sport's placeholder crest, so it looks broadcast-complete on add. For
  // every sport this app supports the web's map resolves to Brazil / Spain.
  // Real template/match flags override these.
  const effFlagA = overA || flagA || getPlaceholderCrest(ctx.sport, 0);
  const effFlagB = overB || flagB || getPlaceholderCrest(ctx.sport, 1);
  const effLogoA = overA || logoA;
  const effLogoB = overB || logoB;

  // Per-overlay name handling (custom names / abbreviation) resolves BEFORE the
  // court swap, so an override always names the team it was typed for.
  const named = overlayTeamNames(item, inst, teamA, teamB);
  const nameA = named.teamA;
  const nameB = named.teamB;

  const swap = isCourtSwapped;
  const cols = board?.columns
    ? swap
      ? board.columns.map(c => ({a: c.b, b: c.a, current: c.current}))
      : board.columns
    : [];
  // `cells` is the per-frame box list (see scoring/index.js#scoreCells); it is
  // NOT the same as `cols` for padel (which gains a live point box) or table
  // tennis (always two boxes), so it swaps sides separately.
  const cells = board?.cells
    ? swap
      ? board.cells.map(c => ({a: c.b, b: c.a}))
      : board.cells
    : [];

  const servingTeam = score.servingTeam
    ? score.servingTeam === 'A'
      ? swap
        ? 'B'
        : 'A'
      : swap
      ? 'A'
      : 'B'
    : null;

  return {
    ...(item.props || {}),
    ...resolvedFields,
    animated,
    teamA: swap ? nameB : nameA,
    teamB: swap ? nameA : nameB,
    pointsA: swap ? display.pointsB : display.pointsA,
    pointsB: swap ? display.pointsA : display.pointsB,
    gamesA: swap ? score.gamesB : score.gamesA,
    gamesB: swap ? score.gamesA : score.gamesB,
    setsA: swap ? score.setsB : score.setsA,
    setsB: swap ? score.setsA : score.setsB,
    servingTeam,
    sets: cols,
    cells,
    boxModel: board?.boxModel || 'perGame',
    showPoints: board?.points != null,
    // Match length, for boards that reserve a column per possible game.
    bestOf: board?.bestOf ?? 3,
    // Some boards drop their live capsule once the match is decided.
    matchOver: !!score.matchOver,
    notice,
    showNotice,
    flagA: swap ? effFlagB : effFlagA,
    flagB: swap ? effFlagA : effFlagB,
    seedA: swap ? seedB : seedA,
    seedB: swap ? seedA : seedB,
    teamAColor: swap ? teamBColor : teamAColor,
    teamBColor: swap ? teamAColor : teamBColor,
    logoA: swap ? effLogoB : effLogoA,
    logoB: swap ? effLogoA : effLogoB,
    sponsors,
    clock,
    width,
  };
}

const styles = StyleSheet.create({
  frame: {backgroundColor: 'transparent', overflow: 'hidden'},
});

export default OverlayStackCanvas;
