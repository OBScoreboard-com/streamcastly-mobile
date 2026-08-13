import fs from 'fs';
import path from 'path';
import * as padelM from '../../src/features/streaming/scoring/padel';
import * as rallyM from '../../src/features/streaming/scoring/rallyPoint';
import {SPORTS} from '../../src/features/streaming/scoring';
import {deriveNotice} from '../../src/features/streaming/scoring/notice';

/**
 * DIFFERENTIAL test: the same point sequence through mobile's engines and the
 * web's, comparing the scoreboard after every single point.
 *
 * The other scoring tests assert rules we believe in; this one asserts that two
 * independent implementations AGREE, which catches the rules nobody thought to
 * write a case for. The web's engines are imported and executed directly
 * (packages/scoreboard-core is plain TypeScript with no runtime imports), so
 * this compares behaviour rather than a re-reading of the source.
 *
 * The web repo is a sibling checkout; when it is absent everything here skips.
 *
 * ── Known, deliberate differences ────────────────────────────────────────────
 * Three divergences are real and are pinned below rather than normalised away,
 * because each is a place where copying the web would make mobile WRONG:
 *
 *  1. TIEBREAK OPENING SERVER (tennis/padel). The 1-2-2-2 pattern is identical;
 *     only who serves the FIRST tiebreak point differs. Mobile follows the game
 *     rotation (at 6-6, twelve games played, the game-1 server is up again);
 *     the web derives it from whoever won the twelfth game.
 *
 *     NOTE: an earlier version of this file claimed the web ended its tiebreak
 *     at 6 points. That was wrong — it read `firstToGames` from the PACKAGE
 *     default (6) instead of the value the app passes (7, see
 *     app/(home)/overlay-form.tsx). With the app's real config the whole tennis
 *     match is identical, point for point. Always drive these with the app's
 *     config, not the package's literal defaults.
 *  2. PADEL SET VIA TIEBREAK. The web does not increment `sets[]` for a set won
 *     in a tiebreak — its own header calls this a "known store quirk preserved
 *     on purpose". Mobile counts the set.
 *  4. PADEL SET WON ON AN ADVANTAGE POINT. The web's advantage / golden-point
 *     branches `return` before the set-status check runs, so a set won on such
 *     a point is only registered on the FOLLOWING rally — the scoreboard shows
 *     6-4 with sets 0-0 for one point. Mobile awards the set immediately.
 *  3. (RESOLVED) PICKLEBALL DECIDING GAME and TABLE-TENNIS OPENING SERVE were
 *     divergences until mobile was changed to reproduce them, by request, so
 *     the two agree during a broadcast. The web does not increment `legs[]` for
 *     the match-winning pickleball game, and its ping-pong flag starts false
 *     while player 1 already serves so games 1-2 share an opener. Both are now
 *     asserted as MATCHING above, not excepted.
 *
 * Display conventions used to differ here too — mobile rendered deuce as 'Deuce'
 * and advantage as 'Ad'/'40' where the web renders '40'/'40' and 'AD'/blank (its
 * own comment calls the blank a "display artifact"). Mobile now matches, so the
 * normalisation those needed is gone.
 */
const WEB = path.join(
  __dirname,
  '../../../OBScoreboard_Frontend/packages/scoreboard-core/src/sports',
);
const haveWeb = fs.existsSync(WEB);
const d = haveWeb ? describe : describe.skip;

const web = name => require(`${WEB}/${name}`);

// Deterministic point sequence — a fixed seed makes a failure reproducible.
// eslint-disable-next-line no-bitwise
const lcg = seed => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const SEEDS = [1, 7, 42, 99, 12345];

/**
 * Both sides to plain strings, and NOTHING else.
 *
 * This used to fold 'Deuce'→'40', 'AD'→'Ad' and ''→'40' to paper over mobile's
 * old display wording. That also meant a side genuinely blank where the other
 * showed 40 would have compared equal. Mobile now renders exactly what the web
 * does, so the comparison can be literal — including the blank the web leaves
 * opposite an advantage.
 */
const norm = v => (v === null || v === undefined ? '' : String(v));

d('rally sports agree point for point', () => {
  // Two different state shapes on the web side: badminton and pickleball keep a
  // list of game frames, ping-pong keeps a flat `points` pair like tennis.
  const CASES = {
    badminton: ['badminton', 'initialBadmintonState', 'applyBadmintonPoint', 'frames'],
    pickleball: ['pickleball', 'initialPickleballState', 'applyPickleballPoint', 'frames'],
    tabletennis: ['pingpong', 'initialPingPongState', 'applyPingPongPoint', 'flat'],
  };

  test.each(Object.keys(CASES))('%s', sport => {
    const [file, initKey, applyKey, shape] = CASES[sport];
    const mod = web(file);
    const cfg = SPORTS[sport].config;

    for (const seed of SEEDS) {
      const rnd = lcg(seed);
      let w = mod[initKey];
      let m = rallyM.createInitialState(cfg);
      let points = 0;

      while (!m.matchOver && points < 500) {
        const side = rnd() < 0.5 ? 0 : 1;
        w = mod[applyKey](w, side);
        m = rallyM.awardPoint(m, side ? 'B' : 'A', cfg);
        points++;

        const frame =
          shape === 'frames'
            ? w.games[w.gameNumber] || {player1: 0, player2: 0}
            : {player1: w.points[0], player2: w.points[1]};
        const where = `${sport} seed ${seed} point ${points}`;
        // Serve too: the indicator is on screen every point, so a mismatch is
        // as visible as a wrong score. Table tennis needed the web's
        // opening-serve quirk reproduced before this could hold.
        if (w.isFirstServer !== undefined) {
          expect(`${where}: serve ${m.servingTeam}`).toBe(
            `${where}: serve ${w.isFirstServer ? 'A' : 'B'}`,
          );
        }
        // At match end the two present the SCORE differently and by sport:
        // badminton keeps the deciding game on screen (its own comment says so),
        // ping-pong clears it. Presentation, not scoring.
        if (m.matchOver) break;
        // Current game score must match on every point, in every sport.
        expect(`${where}: ${m.pointsA}-${m.pointsB}`).toBe(
          `${where}: ${frame.player1}-${frame.player2}`,
        );

        // Games won — no exceptions any more: mobile now reproduces the web's
        // deciding-game tally for pickleball (see rallyPoint.countDecidingGame).
        expect(`${where}: legs ${m.setsA}-${m.setsB}`).toBe(
          `${where}: legs ${w.legs[0]}-${w.legs[1]}`,
        );
      }
      expect(points).toBeGreaterThan(20); // the match actually played out
    }
  });
});

d('tennis agrees until the web’s tiebreak target', () => {
  test('games and sets track through every completed game', () => {
    const {initialTennisState, applyTennisPoint} = web('tennis');
    const cfg = SPORTS.tennis.config;

    for (const seed of SEEDS) {
      const rnd = lcg(seed);
      // The web APP always plays tiebreak sets: stores/scoreboard.ts, the
      // overlay form and onboarding all set 't'. Only the extracted package's
      // literal default is 'a', so the package default would not be a fair
      // comparison.
      // The app's real tennis config: tiebreakLegs 6 decides the SET, and
      // firstToGames 7 is the TIEBREAK point target (overlay-form.tsx). The
      // package's own defaults are not what production runs.
      let w = {
        ...initialTennisState,
        gameModeLegs: 't',
        firstToGames: 7,
        tiebreakLegs: 6,
      };
      let m = padelM.createInitialState(cfg);

      for (let i = 0; i < 400 && !m.matchOver; i++) {
        const side = rnd() < 0.5 ? 0 : 1;
        w = applyTennisPoint(w, side);
        m = padelM.awardPoint(m, side ? 'B' : 'A', cfg);

        const dp = padelM.displayPoints(m, cfg);
        const where = `tennis seed ${seed} point ${i + 1}`;
        // Tiebreak points are plain integers on both sides.
        const mine = m.inTiebreak
          ? `${m.tiebreakA}-${m.tiebreakB}`
          : `${norm(dp.pointsA)}-${norm(dp.pointsB)}`;
        expect(`${where}: ${mine}`).toBe(
          `${where}: ${norm(w.points[0])}-${norm(w.points[1])}`,
        );
        // After the final point the two present the result differently —
        // mobile keeps the deciding set's games on screen, the web clears them.
        // That is presentation, not scoring, so the diff ends at match point.
        if (m.matchOver) {
          expect(m.setsA + m.setsB).toBe(w.sets[0] + w.sets[1]);
          break;
        }
        expect(`${where}: games ${m.gamesA}-${m.gamesB} sets ${m.setsA}-${m.setsB}`).toBe(
          `${where}: games ${w.legs[0]}-${w.legs[1]} sets ${w.sets[0]}-${w.sets[1]}`,
        );
      }
    }
  });

  test('the tiebreak runs identically — only the opening server differs', () => {
    const {initialTennisState, applyTennisPoint} = web('tennis');
    const cfg = SPORTS.tennis.config;
    const rnd = lcg(7);
    let w = {...initialTennisState, gameModeLegs: 't', firstToGames: 7, tiebreakLegs: 6};
    let m = padelM.createInitialState(cfg);
    let compared = 0;
    let wasInTiebreak = false;
    const serveGap = [];

    for (let i = 0; i < 400 && !m.matchOver; i++) {
      const side = rnd() < 0.5 ? 0 : 1;
      w = applyTennisPoint(w, side);
      m = padelM.awardPoint(m, side ? 'B' : 'A', cfg);
      if (!m.inTiebreak || !w.scoreIsTiebreaker) {
        wasInTiebreak = false;
        continue;
      }
      // Points match exactly, all the way to the end of the tiebreak.
      expect(`${m.tiebreakA}-${m.tiebreakB}`).toBe(`${w.points[0]}-${w.points[1]}`);
      // A fresh tiebreak starts its own run — a match can contain several and
      // they need not open on the same side. Grouped on the RISING EDGE, not on
      // a point count: the first row of a tiebreak is 0-0, so keying off "one
      // point played" silently appended the next tiebreak's opener to the
      // previous run.
      if (!wasInTiebreak) serveGap.push([]);
      wasInTiebreak = true;
      serveGap[serveGap.length - 1].push(
        m.servingTeam === (w.isFirstServer ? 'A' : 'B'),
      );
      compared++;
    }
    expect(compared).toBeGreaterThan(5); // the tiebreak really was exercised
    // WITHIN one tiebreak the 1-2-2-2 rotation is the same shape on both sides,
    // so the two agree either throughout or not at all. A mixture would mean
    // the pattern itself drifted — which is exactly the bug this caught: mobile
    // fed the already-swapped server back into an absolute formula, producing a
    // 3-point cycle instead of 1-2-2-2.
    for (const run of serveGap) expect(new Set(run).size).toBe(1);
  });
});

d('padel agrees until a set is won in a tiebreak', () => {
  test('points and games track exactly', () => {
    const {initialPadelState, applyPadelPoint} = web('padel');
    const cfg = SPORTS.padel.config;

    for (const seed of SEEDS) {
      const rnd = lcg(seed);
      let w = initialPadelState;
      let m = padelM.createInitialState(cfg);

      for (let i = 0; i < 400 && !m.matchOver; i++) {
        const side = rnd() < 0.5 ? 0 : 1;
        w = applyPadelPoint(w, side);
        m = padelM.awardPoint(m, side ? 'B' : 'A', cfg);
        // Stop at a tiebreak (difference 2) and at match end: on the final
        // point the web pops two frames, so last/second-to-last no longer mean
        // game/set and the comparison would be reading the wrong objects.
        if (m.inTiebreak || w.frames[w.frames.length - 1].type === 'tiebreak') break;
        if (m.matchOver || w.gameIsOver) break;
        // Stop at the first completed set: the web registers a set won on an
        // ADVANTAGE point one rally late (difference 4 below), so everything
        // after that boundary is offset by one and no longer comparable.
        if (m.setsA + m.setsB > 0 || w.sets[0] + w.sets[1] > 0) break;

        const dp = padelM.displayPoints(m, cfg);
        // `frames` grows: the last entry is the current GAME, the one before
        // it the current SET. frames[0] is only the current set during set 1.
        const pf = w.frames[w.frames.length - 1];
        const gf = w.frames[w.frames.length - 2];
        const where = `padel seed ${seed} point ${i + 1}`;
        expect(`${where}: ${norm(dp.pointsA)}-${norm(dp.pointsB)}`).toBe(
          `${where}: ${norm(pf.player1)}-${norm(pf.player2)}`,
        );
        expect(`${where}: games ${m.gamesA}-${m.gamesB}`).toBe(
          `${where}: games ${gf.player1}-${gf.player2}`,
        );
      }
    }
  });
});

// Notices are what the operator actually sees on air, so they get the same
// treatment as the score: the same rally sequence through both, compared.
d('padel star-point notices match the web', () => {
  test('Deuce 1 -> Deuce 2 -> Star Point, in step', () => {
    const {initialPadelState, applyPadelPoint} = web('padel');
    const cfg = padelM.defaultConfig({pointMode: 'star'});
    let w = {...initialPadelState, padelPointMode: 'star'};
    let m = padelM.createInitialState(cfg);

    // 3-0, pulled back to 3-3, then alternate through three deuces.
    const seq = [0, 0, 0, 1, 1, 1, 0, 1, 0, 1];
    const seen = [];
    for (const side of seq) {
      w = applyPadelPoint(w, side);
      m = padelM.awardPoint(m, side ? 'B' : 'A', cfg);
      const mine = deriveNotice({
        matchOver: m.matchOver,
        criticalPoint: padelM.getCriticalPoint(m, cfg),
        inTiebreak: m.inTiebreak,
        starDeuce: padelM.starDeuceOrdinal(m, cfg),
      });
      // The web latches `notice` and hides it with showNotice; compare only
      // what is actually on air.
      const theirs = w.showNotice ? w.notice : undefined;
      if (theirs) expect(mine).toBe(theirs);
      if (mine) seen.push(mine);
    }
    expect(seen).toEqual(['Deuce 1', 'Deuce 2', 'Star Point']);
  });
});

// These pin the three differences as FACTS about the web, so if the web is ever
// fixed these fail and tell us mobile can stop diverging.
d('the known web quirks are still present', () => {
  test('the web tiebreak target IS the app-supplied firstToGames', () => {
    // The app passes 7 (overlay-form.tsx), so this reads as "first to 7" in
    // production — it is not the 6 the package default would suggest.
    //
    // Asserted BEHAVIOURALLY. This used to grep for the old engine's
    // `cs1 >= state.firstToGames` line, which the tennis rewrite (5118dbf3)
    // deleted while keeping the rule: `getPointsToWinTiebreak` still falls back
    // to the set target, and its own comment spells out why ("boards configured
    // for short sets depend on that"). A textual pin fails on a refactor that
    // changed nothing, so drive the engine instead.
    const {initialTennisState, applyTennisPoint} = web('tennis');
    let w = {
      ...initialTennisState,
      // The app's config: tiebreak set, tiebreak point target 7, set at 6-6.
      gameModeLegs: 't',
      firstToGames: 7,
      tiebreakLegs: 6,
      scoreIsTiebreaker: true,
      sets: [0, 0],
    };
    // 6-6 in the tiebreak is NOT a win at this config; 7-6 is not either
    // (win by two), and 8-6 is.
    for (let i = 0; i < 6; i++) {
      w = applyTennisPoint(w, 0);
      w = applyTennisPoint(w, 1);
    }
    expect(w.points).toEqual([6, 6]);
    expect(w.sets).toEqual([0, 0]);
    w = applyTennisPoint(w, 0);
    expect(w.sets).toEqual([0, 0]);
    w = applyTennisPoint(w, 0);
    expect(w.sets).toEqual([1, 0]);
    expect(w.scoreIsTiebreaker).toBe(false);
  });

  test('web padel does not count a set won in a tiebreak', () => {
    const src = fs.readFileSync(path.join(WEB, 'padel.ts'), 'utf8');
    expect(src).toContain('a set won via tiebreak does not');
  });

  test('web padel registers an advantage set win one point late', () => {
    // Behavioural, not textual: drive the exact sequence that exposes it.
    const {initialPadelState, applyPadelPoint} = web('padel');
    const cfg = SPORTS.padel.config;
    const rnd = lcg(99);
    let w = initialPadelState;
    let m = padelM.createInitialState(cfg);
    let found = null;

    for (let i = 0; i < 120 && !found; i++) {
      const side = rnd() < 0.5 ? 0 : 1;
      w = applyPadelPoint(w, side);
      m = padelM.awardPoint(m, side ? 'B' : 'A', cfg);
      const mobileTookSet = m.setsA + m.setsB > 0;
      const webTookSet = w.sets[0] + w.sets[1] > 0;
      if (mobileTookSet && !webTookSet) found = i + 1;
    }

    expect(found).toBeTruthy(); // the lag is reproducible
    // The web catches up on the very next rally, so it is a one-point lag and
    // not a lost set.
    w = applyPadelPoint(w, 0);
    expect(w.sets[0] + w.sets[1]).toBe(1);
  });

  test('web pickleball does not count the deciding game — and mobile matches', () => {
    const src = fs.readFileSync(path.join(WEB, 'pickleball.ts'), 'utf8');
    expect(src).toContain('state.legs[side] + 2 < state.bestOfGames - state.legs[side]');
    // Reproduced on purpose so the two agree on air.
    expect(SPORTS.pickleball.config.countDecidingGame).toBe(false);
  });

  test('web ping-pong repeats the opening server for game 2 — and mobile matches', () => {
    // Its flag starts false while player 1 already serves, so the first flip
    // lands back on the same side.
    const src = fs.readFileSync(path.join(WEB, 'pingpong.ts'), 'utf8');
    expect(src).toContain('const isInitialGameServe = !state.isInitialGameServe;');
    expect(src).toContain('isInitialGameServe: false');
  });
});
