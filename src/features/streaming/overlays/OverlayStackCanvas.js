import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import {getCatalogItem} from '../../../components/overlays/catalog';
import {ORIENTATION, frameHeight} from '../orientation';
import OverlayBoundary from '../../../components/overlays/OverlayBoundary';
import {SAMPLE_FLAG_A, SAMPLE_FLAG_B} from '../../../assets/sample';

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
const OverlayStackCanvas = forwardRef(function OverlayStackCanvas(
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
  // Pad off the SHORT edge so the inset looks the same in both orientations —
  // 3% of a portrait frame's height would be a far bigger gap than 3% of its
  // width, and the boards would sit noticeably lower than they do landscape.
  const pad = Math.round(Math.min(width, height) * 0.03);
  const frameStyle = fillParent ? StyleSheet.absoluteFill : {width, height};

  // index 0 = front -> render reversed so it paints on top.
  const ordered = stack.filter(o => o.visible).reverse();

  return (
    <View ref={ref} collapsable={false} style={[styles.frame, frameStyle]}>
      {ordered.map(inst => {
        const item = getCatalogItem(inst.catalogId);
        if (!item) return null;
        const node = renderInstance(item, inst, context, width, animated, orientation);
        if (!node) return null;
        // Items with an explicit `layout` (fractional x/y/w of the frame) are
        // placed absolutely — used by coordinated sets like the Watch-Along
        // overlays so they arrange into one broadcast layout instead of
        // stacking on the same anchor. Everything else uses anchor alignment.
        const wrapStyle = item.layout
          ? {
              position: 'absolute',
              left: `${item.layout.x * 100}%`,
              top: `${item.layout.y * 100}%`,
            }
          : [StyleSheet.absoluteFill, placeStyle(inst.position, item.full, pad)];
        return (
          <View key={inst.instanceId} style={wrapStyle} pointerEvents="none">
            <OverlayBoundary>{node}</OverlayBoundary>
          </View>
        );
      })}
    </View>
  );
});

// ── placement ───────────────────────────────────────────────────────────────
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

function placeStyle(position, full, pad) {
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

function renderInstance(item, inst, ctx, frameWidth, animated, orientation) {
  const Comp = item.component;
  const frac = item.layout ? item.layout.w : item.widthFrac || 0.4;
  const w = Math.round(frameWidth * scaleFrac(frac, orientation));

  if (item.category === 'scoreboard') {
    return <Comp {...buildScoreboardProps(item, inst, ctx, w, animated)} />;
  }

  // Common graphic — mirror CommonOverlayLayer's config -> props mapping.
  // Resolve default values for fields that are missing or undefined in the instance.
  const resolvedFields = {};
  for (const f of item.fields || []) {
    resolvedFields[f.key] = inst.fields && inst.fields[f.key] !== undefined ? inst.fields[f.key] : f.default;
  }

  const props = {
    ...resolvedFields,
    theme: inst.theme,
    width: w,
    animated,
    fullBleed: item.full,
  };
  // Marquee tickers scroll by `tick` on the burned copy (animated=false).
  if (item.marquee) props.tick = ctx.tick || 0;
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
  } = ctx;

  // Never-empty rule: a board with no flag set falls back to a sample nation
  // flag (Team A → India, Team B → Indonesia) so it looks broadcast-complete on
  // add. Real template/match flags override these. See assets/sample.
  const effFlagA = flagA || SAMPLE_FLAG_A;
  const effFlagB = flagB || SAMPLE_FLAG_B;

  const swap = isCourtSwapped;
  const cols = board?.columns
    ? swap
      ? board.columns.map(c => ({a: c.b, b: c.a, current: c.current}))
      : board.columns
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

  const resolvedFields = {};
  for (const f of item.fields || []) {
    resolvedFields[f.key] = inst.fields && inst.fields[f.key] !== undefined ? inst.fields[f.key] : f.default;
  }

  return {
    ...(item.props || {}),
    ...resolvedFields,
    animated,
    teamA: swap ? teamB : teamA,
    teamB: swap ? teamA : teamB,
    pointsA: swap ? display.pointsB : display.pointsA,
    pointsB: swap ? display.pointsA : display.pointsB,
    gamesA: swap ? score.gamesB : score.gamesA,
    gamesB: swap ? score.gamesA : score.gamesB,
    setsA: swap ? score.setsB : score.setsA,
    setsB: swap ? score.setsA : score.setsB,
    servingTeam,
    sets: cols,
    showPoints: board?.points != null,
    flagA: swap ? effFlagB : effFlagA,
    flagB: swap ? effFlagA : effFlagB,
    seedA: swap ? seedB : seedA,
    seedB: swap ? seedA : seedB,
    teamAColor: swap ? teamBColor : teamAColor,
    teamBColor: swap ? teamAColor : teamBColor,
    logoA: swap ? logoB : logoA,
    logoB: swap ? logoA : logoB,
    sponsors,
    clock,
    width,
  };
}

const styles = StyleSheet.create({
  frame: {backgroundColor: 'transparent', overflow: 'hidden'},
});

export default OverlayStackCanvas;
