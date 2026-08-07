// Pure rules behind the onboarding studio steps. Kept free of React and I/O
// so jest can exercise them directly (OnboardingScreen itself can't be
// rendered under jest — its import graph touches native modules).
import {
  createOverlayInstance,
  getCatalogItem,
} from '../../components/overlays/catalog';
import {getSport} from '../streaming/scoring';

// The sport's engine defaults, verbatim. Tennis-style configs already carry
// goldenPoint/setsToWin; rally configs carry pointsToWin/gamesToWin/... —
// nothing may be appended across the board (rally engines reject tennis keys).
export function defaultScoringFor(sport) {
  return {...getSport(sport).config};
}

// A fresh stack: just the sport's default scoreboard.
export function seedStack(sport) {
  const inst = createOverlayInstance(getSport(sport).defaultScoreboardId);
  return inst ? [inst] : [];
}

/**
 * Remove every instance of a catalog item from the stack — the counterpart to
 * `addFromLibrary`, for the library's Add/Remove toggle.
 *
 * The library will not offer Remove on the last scoreboard, but this guards it
 * too: `addFromLibrary` SWAPS boards rather than appending, and seeds one under
 * the first layer added to an empty stack, so a stack with no board is a state
 * the rest of this module assumes cannot happen.
 */
export function removeFromLibrary(stack, catalogId) {
  const next = stack.filter(o => o.catalogId !== catalogId);
  const lostLastBoard =
    stack.some(o => o.category === 'scoreboard') &&
    !next.some(o => o.category === 'scoreboard');
  return lostLastBoard ? stack : next;
}

// Same rule as TemplateEditorScreen's addOverlayFromLibrary: a scoreboard add
// SWAPS the existing board layer (or creates it at the front); anything else
// appends — and the first layer on an empty stack seeds the scoreboard
// beneath it so the board always renders on stream.
export function addFromLibrary(stack, catalogId, fallbackScoreboardId) {
  const item = getCatalogItem(catalogId);
  if (!item) return stack;

  if (item.category === 'scoreboard') {
    const existing = stack.find(o => o.category === 'scoreboard');
    if (existing) {
      return stack.map(o =>
        o.category === 'scoreboard' ? {...o, catalogId} : o,
      );
    }
    const inst = createOverlayInstance(catalogId);
    return inst ? [inst, ...stack] : stack;
  }

  const inst = createOverlayInstance(catalogId);
  if (!inst) return stack;
  if (stack.length) return [...stack, inst];
  // No fallback board id means a COMMON stream — clean graphics, never an
  // auto-seeded scoreboard.
  if (!fallbackScoreboardId) return [inst];
  const sb = createOverlayInstance(fallbackScoreboardId);
  return sb ? [sb, inst] : [inst];
}

// Switching sport mid-funnel: the board layer swaps to the new sport's
// default; layers whose catalog item doesn't apply to the new sport are
// dropped; sport-neutral layers (titles, sponsors, lower thirds) survive.
export function applySportChange(stack, newSport) {
  const board = getSport(newSport).defaultScoreboardId;
  return stack
    .filter(o => {
      if (o.category === 'scoreboard') return true;
      const item = getCatalogItem(o.catalogId);
      return !!item && (item.sports == null || item.sports.includes(newSport));
    })
    .map(o => (o.category === 'scoreboard' ? {...o, catalogId: board} : o));
}
