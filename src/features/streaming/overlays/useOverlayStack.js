import {useCallback, useState} from 'react';
import {createOverlayInstance} from '../../../components/overlays/catalog';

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
 *   { instanceId, catalogId, category, position, theme, visible, fields }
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

  const setPosition = useCallback(
    (instanceId, position) => patchInstance(instanceId, {position}),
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

  return {
    // State
    stack: pvw, // the editable/preview stack the manager renders
    program: pgm, // what's on air (=== stack when not staged)
    staged,
    dirty: staged && pgm !== pvw,
    // Mutations
    addOverlay,
    removeOverlay,
    patchInstance,
    updateFields,
    toggleVisible,
    setTheme,
    setPosition,
    reorder,
    setStack,
    // Program control
    take,
    revert,
  };
}
