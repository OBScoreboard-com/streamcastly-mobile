import {useCallback, useMemo, useState} from 'react';
import {createOverlayInstance} from '../../../components/overlays/catalog';
import {
  clampFreePosition,
  clampScale,
  placementOf,
  placementPatch,
} from '../overlayPosition';
import {getCatalogItem} from '../../../components/overlays/catalog';

/**
 * Overlay-stack store — the Program / Preview model from the streams redesign
 * (see docs/streams-redesign.md §2, §6).
 *
 * Two modes via `staged`:
 *   staged = false  (pre-stream, e.g. the Stream Detail hub)
 *     Edits apply immediately to the single stack. There is no Program/Preview
 *     split and `take()` is a no-op. `stack` is what you persist to the
 *     template's `overlays` column.
 *
 *   staged = true   (live, on StreamScreen)
 *     Edits stage in PREVIEW (`pvw`). PROGRAM (`pgm`) is what's burned into the
 *     live feed. `take()` commits PVW -> PGM. A consumer watches `program` and
 *     re-composites + pushes to native (Phase 4/5) whenever it changes.
 *
 * Dirty detection is reference-based: every edit creates a new `pvw` array,
 * while `take()`/`revert()` re-point the two at the same reference, so
 * `pgm !== pvw` is exactly "preview has un-taken changes".
 *
 * Overlay instance shape (see catalog.createOverlayInstance):
 *   { instanceId, catalogId, category, position, scale, placements, theme,
 *     visible, fields, customColors }
 * `position` is either a named anchor or a dragged {x, y} fraction of the
 * frame; `scale` multiplies the catalog width; `customColors` holds only the
 * colour slots the user changed (see components/overlays/overlayColors.js).
 * `placements` holds one {position, scale} PER ORIENTATION and is what every
 * editor writes now — the top-level pair is the fallback for stacks saved
 * before a broadcast could be arranged twice (overlayPosition#placementOf).
 */
export default function useOverlayStack({initialStack = [], staged = false} = {}) {
  const [pgm, setPgm] = useState(initialStack);
  const [pvw, setPvw] = useState(initialStack);

  // Apply a transform to the editable stack. In staged mode that's PREVIEW
  // only; otherwise PROGRAM and PREVIEW move together (edits are "live").
  const edit = useCallback(
    updater => {
      setPvw(prev => updater(prev));
      if (!staged) setPgm(prev => updater(prev));
    },
    [staged],
  );

  const addOverlay = useCallback(
    (catalogId, overrides) => {
      const inst = createOverlayInstance(catalogId, overrides);
      if (!inst) return null;
      edit(prev => [...prev, inst]);
      return inst.instanceId;
    },
    [edit],
  );

  const removeOverlay = useCallback(
    instanceId => edit(prev => prev.filter(o => o.instanceId !== instanceId)),
    [edit],
  );

  /**
   * Remove EVERY instance of a catalog item. The overlay library shows one tile
   * per catalog id with a binary added/not-added state, so "remove" there has
   * to clear all of them — removing just one would leave the tile still marked
   * as added, which reads as the tap having failed. Per-instance removal is the
   * layer list's job (removeOverlay).
   */
  const removeByCatalogId = useCallback(
    catalogId => edit(prev => prev.filter(o => o.catalogId !== catalogId)),
    [edit],
  );

  const patchInstance = useCallback(
    (instanceId, patch) =>
      edit(prev =>
        prev.map(o => (o.instanceId === instanceId ? {...o, ...patch} : o)),
      ),
    [edit],
  );

  const updateFields = useCallback(
    (instanceId, fieldsPatch) =>
      edit(prev =>
        prev.map(o =>
          o.instanceId === instanceId
            ? {...o, fields: {...o.fields, ...fieldsPatch}}
            : o,
        ),
      ),
    [edit],
  );

  const toggleVisible = useCallback(
    instanceId =>
      edit(prev =>
        prev.map(o =>
          o.instanceId === instanceId ? {...o, visible: !o.visible} : o,
        ),
      ),
    [edit],
  );

  const setTheme = useCallback(
    (instanceId, theme) => patchInstance(instanceId, {theme}),
    [patchInstance],
  );

  /**
   * Write ONE FIELD of a layer's placement, in ONE orientation.
   *
   * Placement is per-orientation (overlayPosition#placementOf), so every one of
   * these takes the orientation being edited and rewrites only that slot. The
   * current placement is resolved first and the change spread over it, because
   * a slot holds a complete {position, scale} — writing a bare scale into an
   * empty slot would drop the layer back to its default position.
   */
  const setPlacement = useCallback(
    (instanceId, orientation, change) =>
      edit(prev =>
        prev.map(o => {
          if (o.instanceId !== instanceId) return o;
          const cur = placementOf(o, orientation, getCatalogItem(o.catalogId));
          return {...o, ...placementPatch(o, orientation, {...cur, ...change})};
        }),
      ),
    [edit],
  );

  const setPosition = useCallback(
    (instanceId, position, orientation) =>
      setPlacement(instanceId, orientation, {position}),
    [setPlacement],
  );

  // Drop the layer at a fractional {x, y} of the frame — switches it out of
  // anchor mode. `setPosition` with an anchor name puts it back.
  const setFreePosition = useCallback(
    (instanceId, xy, orientation) =>
      setPlacement(instanceId, orientation, {position: clampFreePosition(xy)}),
    [setPlacement],
  );

  const setScale = useCallback(
    (instanceId, scale, orientation) =>
      setPlacement(instanceId, orientation, {scale: clampScale(scale)}),
    [setPlacement],
  );

  // Per-instance colour overrides. Only the slots the user actually moved are
  // stored; everything else falls back to the catalog item's defaults at render
  // time (see overlayColors.resolveOverlayColors).
  const setColors = useCallback(
    (instanceId, colorsPatch) =>
      edit(prev =>
        prev.map(o =>
          o.instanceId === instanceId
            ? {...o, customColors: {...o.customColors, ...colorsPatch}}
            : o,
        ),
      ),
    [edit],
  );

  const resetColors = useCallback(
    instanceId => patchInstance(instanceId, {customColors: {}}),
    [patchInstance],
  );

  // Layer order is z-order with index 0 = FRONT (top of the layer list is on
  // top). The compositor paints the stack back-to-front, i.e. last index first.
  const reorder = useCallback(
    (from, to) =>
      edit(prev => {
        if (
          from === to ||
          from < 0 ||
          to < 0 ||
          from >= prev.length ||
          to >= prev.length
        ) {
          return prev;
        }
        const next = [...prev];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      }),
    [edit],
  );

  // Replace the whole stack (e.g. reseeding from a loaded template).
  const setStack = useCallback(
    next => {
      setPvw(next);
      if (!staged) setPgm(next);
    },
    [staged],
  );

  // Commit preview -> program (staged mode). No-op otherwise.
  const take = useCallback(() => setPgm(pvw), [pvw]);

  // Discard staged edits, reverting preview to the on-air program.
  const revert = useCallback(() => setPvw(pgm), [pgm]);

  return useMemo(
    () => ({
      // State
      stack: pvw, // the editable/preview stack the manager renders
      program: pgm, // what's on air (=== stack when not staged)
      staged,
      dirty: staged && pgm !== pvw,
      // Mutations
      addOverlay,
      removeOverlay,
      removeByCatalogId,
      patchInstance,
      updateFields,
      toggleVisible,
      setTheme,
      setPlacement,
      setPosition,
      setFreePosition,
      setScale,
      setColors,
      resetColors,
      reorder,
      setStack,
      // Program control
      take,
      revert,
    }),
    [
      pvw,
      pgm,
      staged,
      addOverlay,
      removeOverlay,
      removeByCatalogId,
      patchInstance,
      updateFields,
      toggleVisible,
      setTheme,
      setPlacement,
      setPosition,
      setFreePosition,
      setScale,
      setColors,
      resetColors,
      reorder,
      setStack,
      take,
      revert,
    ],
  );
}
