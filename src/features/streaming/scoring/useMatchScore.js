import {useCallback, useMemo, useState} from 'react';
import {getSport, toBoard, DEFAULT_SPORT} from './index';

/**
 * React hook around any sport's scoring engine. Selects the engine from the
 * sport registry, then manages an undo/redo history by snapshotting before
 * each awardPoint call. Generalizes the former usePadelScore hook.
 *
 *   const { state, display, board, awardPoint, undo, redo, reset,
 *           canUndo, canRedo, lastEvent, criticalPoint }
 *     = useMatchScore({ sport: 'badminton', ...configOverrides });
 *
 * `board` is the sport-neutral model (columns / points pill / sets won) that
 * the scoreboard components render — see scoring/index.js#toBoard.
 */
export default function useMatchScore({sport = DEFAULT_SPORT, ...configOverrides} = {}) {
  const meta = getSport(sport);
  const engine = meta.engine;

  const config = useMemo(
    () => ({...engine.defaultConfig(meta.config), ...configOverrides}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      sport,
      configOverrides.goldenPoint,
      configOverrides.setsToWin,
      configOverrides.gamesToWin,
      configOverrides.pointsToWin,
      configOverrides.initialServer,
      configOverrides.tiebreak,
      configOverrides.tiebreakTo,
    ],
  );

  const [past, setPast] = useState([]);
  const [present, setPresent] = useState(() => engine.createInitialState(config));
  const [future, setFuture] = useState([]);
  // Last point-award transition (game/set/match win). Carries a timestamp so
  // consumers can retrigger UI animations even when the same logical event
  // recurs (e.g. award → undo → award again).
  const [lastEvent, setLastEvent] = useState(null);

  const awardPoint = useCallback(
    team => {
      const next = engine.awardPoint(present, team, config);
      if (next === present) return; // no-op (e.g. match already over)
      setPast(p => [...p, present]);
      setPresent(next);
      setFuture([]);
      const evt = engine.getMatchEvent(present, next);
      if (evt) setLastEvent({...evt, ts: Date.now()});
    },
    [engine, present, config],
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
    setPresent(engine.createInitialState(config));
    setLastEvent(null);
  }, [engine, config]);

  // Manual state override (score correction, switch server, quick-set states).
  // Snapshots like awardPoint so a bad edit is one Undo away. Accepts either a
  // state object or an updater fn receiving the current state.
  const applyState = useCallback(
    next => {
      const resolved = typeof next === 'function' ? next(present) : next;
      if (!resolved || resolved === present) return;
      setPast(p => [...p, present]);
      setPresent(resolved);
      setFuture([]);
    },
    [present],
  );

  const display = useMemo(
    () => engine.displayPoints(present, config),
    [engine, present, config],
  );

  const board = useMemo(() => toBoard(sport, present, config), [sport, present, config]);

  const criticalPoint = useMemo(
    () => engine.getCriticalPoint(present, config),
    [engine, present, config],
  );

  return {
    state: present,
    display,
    board,
    awardPoint,
    undo,
    redo,
    reset,
    applyState,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    lastEvent,
    criticalPoint,
  };
}
