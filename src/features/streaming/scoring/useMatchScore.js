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

  // Overrides go THROUGH defaultConfig rather than being spread over its
  // result, so the engine can normalise them (e.g. deriving the point mode
  // from a legacy `goldenPoint` boolean, or the BWF cap from pointsToWin).
  const config = useMemo(
    () => engine.defaultConfig({...meta.config, ...configOverrides}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      sport,
      configOverrides.pointMode,
      configOverrides.goldenPoint,
      configOverrides.setsToWin,
      configOverrides.firstToGames,
      configOverrides.gamesToWin,
      configOverrides.pointsToWin,
      configOverrides.initialServer,
      configOverrides.tiebreak,
      configOverrides.tiebreakTo,
    ],
  );

  // History entries are {state, action}: the snapshot BEFORE the action, and
  // the action that moved on from it ({type:'award', team} | {type:'edit'}).
  // Carrying the action is what makes per-team point removal possible — the
  // engines are pure, so any suffix of awards can be replayed onto an earlier
  // snapshot.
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
      setPast(p => [...p, {state: present, action: {type: 'award', team}}]);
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
      setFuture(f => [{state: present, action: previous.action}, ...f]);
      setPresent(previous.state);
      return p.slice(0, -1);
    });
  }, [present]);

  const redo = useCallback(() => {
    setFuture(f => {
      if (f.length === 0) return f;
      const next = f[0];
      setPast(p => [...p, {state: present, action: next.action}]);
      setPresent(next.state);
      return f.slice(1);
    });
  }, [present]);

  // Remove the most recent point AWARDED TO `team`: the history is rewritten
  // as if that point never happened, and every award after it is replayed
  // (engines are pure, so the rest of the match stands). Rewriting — rather
  // than appending an edit snapshot — is what lets the minus button repeat.
  // Never reaches back past a manual edit; an absolute state overwrite makes
  // older replays meaningless. Recover a mis-tap with the team's + button.
  const removeLastPointFor = useCallback(
    team => {
      // Earliest index we may rewind to: just after the last non-award action.
      let start = 0;
      for (let i = past.length - 1; i >= 0; i--) {
        if (past[i].action.type !== 'award') {
          start = i + 1;
          break;
        }
      }
      let j = -1;
      for (let i = past.length - 1; i >= start; i--) {
        if (past[i].action.team === team) {
          j = i;
          break;
        }
      }
      if (j < 0) return;
      const newPast = past.slice(0, j);
      let s = past[j].state;
      for (let i = j + 1; i < past.length; i++) {
        newPast.push({state: s, action: past[i].action});
        s = engine.awardPoint(s, past[i].action.team, config);
      }
      setPast(newPast);
      setPresent(s);
      setFuture([]);
    },
    [engine, past, config],
  );

  // Which sides currently have a removable point, for disabling the buttons.
  const canRemovePoint = useMemo(() => {
    const can = {A: false, B: false};
    for (let i = past.length - 1; i >= 0; i--) {
      const a = past[i].action;
      if (a.type !== 'award') break;
      can[a.team] = true;
      if (can.A && can.B) break;
    }
    return can;
  }, [past]);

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
      setPast(p => [...p, {state: present, action: {type: 'edit'}}]);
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
    removeLastPointFor,
    canRemovePoint,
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
