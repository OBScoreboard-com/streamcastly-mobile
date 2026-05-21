import {useCallback, useMemo, useState} from 'react';
import {
  awardPoint as engineAwardPoint,
  createInitialState,
  defaultConfig,
  displayPoints as engineDisplayPoints,
  getMatchEvent,
  getCriticalPoint,
} from './padel';

/**
 * React hook around the padel engine. Manages an undo/redo history of states
 * by snapshotting before each awardPoint call.
 *
 *   const { state, display, awardPoint, undo, redo, reset, canUndo, canRedo }
 *     = usePadelScore({ goldenPoint, initialServer });
 */
export default function usePadelScore(configOverrides = {}) {
  const config = useMemo(
    () => defaultConfig(configOverrides),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      configOverrides.goldenPoint,
      configOverrides.setsToWin,
      configOverrides.initialServer,
    ],
  );

  const [past, setPast] = useState([]);
  const [present, setPresent] = useState(() => createInitialState(config));
  const [future, setFuture] = useState([]);
  // Last point-award transition (game/set/match win). Carries a timestamp so
  // consumers can retrigger UI animations even when the same logical event
  // recurs (e.g. award → undo → award again).
  const [lastEvent, setLastEvent] = useState(null);

  const awardPoint = useCallback(
    team => {
      const next = engineAwardPoint(present, team, config);
      if (next === present) return; // no-op (e.g. match already over)
      setPast(p => [...p, present]);
      setPresent(next);
      setFuture([]);
      const evt = getMatchEvent(present, next);
      if (evt) setLastEvent({...evt, ts: Date.now()});
    },
    [present, config],
  );

  const undo = useCallback(() => {
    setPast(p => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setFuture(f => [present, ...f]);
      setPresent(previous);
      return p.slice(0, -1);
    });
  }, [present]);

  const redo = useCallback(() => {
    setFuture(f => {
      if (f.length === 0) return f;
      const next = f[0];
      setPast(p => [...p, present]);
      setPresent(next);
      return f.slice(1);
    });
  }, [present]);

  const reset = useCallback(() => {
    setPast([]);
    setFuture([]);
    setPresent(createInitialState(config));
    setLastEvent(null);
  }, [config]);

  const display = useMemo(() => engineDisplayPoints(present, config), [
    present,
    config,
  ]);

  const criticalPoint = useMemo(
    () => getCriticalPoint(present, config),
    [present, config],
  );

  return {
    state: present,
    display,
    awardPoint,
    undo,
    redo,
    reset,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    lastEvent,
    criticalPoint,
  };
}
