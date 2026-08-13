import fs from 'fs';
import path from 'path';
import {SPORTS} from '../../src/features/streaming/scoring';
import {
  resolveCap,
  createInitialState,
  awardPoint,
} from '../../src/features/streaming/scoring/rallyPoint';

/**
 * Parity guard for the FIVE SPORTS' registered rules.
 *
 * The engine tests (padel/tennisStyle/rallyPoint) prove each engine obeys a
 * config it is handed. Nothing proved the config each SPORT is registered with
 * matches the web — so a sport could be wired to best-of-3 while the web plays
 * best-of-5 and every engine test would still pass. That is the gap this fills.
 *
 * Values are read from the web's own rule files rather than copied, so a change
 * there fails here instead of drifting silently. The web repo is a sibling
 * checkout; when it is absent these skip and the shape checks below still run.
 */
const WEB_SPORTS = path.join(
  __dirname,
  '../../../OBScoreboard_Frontend/packages/scoreboard-core/src/sports',
);
const haveWeb = fs.existsSync(WEB_SPORTS);
const d = haveWeb ? describe : describe.skip;

/** A numeric/string default out of a web sport file's defaults block. */
function webDefault(file, key) {
  const src = fs.readFileSync(path.join(WEB_SPORTS, `${file}.ts`), 'utf8');
  // Only the assignment form (`key: 21,`), never the type declaration
  // (`key: number;`) that sits above it in the same file.
  const m = src.match(new RegExp(`^\\s*${key}:\\s*(\\d+|'[a-z]+')\\s*,`, 'm'));
  if (!m) throw new Error(`no default for ${key} in ${file}.ts`);
  return m[1].startsWith("'") ? m[1].slice(1, -1) : Number(m[1]);
}

/**
 * A default out of the web STORE's initial state (stores/scoreboard.ts).
 *
 * The rule package's `initial<Sport>State` objects are not always what the app
 * runs on: the store passes its own literals into every engine, so where the two
 * disagree the store is the one that reaches a broadcast.
 */
const WEB_STORE = path.join(__dirname, '../../../OBScoreboard_Frontend/stores/scoreboard.ts');
function storeDefault(key) {
  const src = fs.readFileSync(WEB_STORE, 'utf8');
  const m = src.match(new RegExp(`^\\s*${key}:\\s*(\\d+|'[a-z]+')\\s*,`, 'm'));
  if (!m) throw new Error(`no store default for ${key}`);
  return m[1].startsWith("'") ? m[1].slice(1, -1) : Number(m[1]);
}

// The web states a match length as bestOfGames; mobile stores what it takes to
// WIN. Same rule, different spelling — convert rather than assert equality.
const toWin = bestOf => Math.ceil(bestOf / 2);

d('the five sports are registered with the web’s rules', () => {
  test('padel', () => {
    const c = SPORTS.padel.config;
    expect(c.firstToGames).toBe(webDefault('padel', 'firstToGames'));
    expect(c.setsToWin).toBe(toWin(webDefault('padel', 'bestOfGames')));
    expect(c.pointMode).toBe(webDefault('padel', 'padelPointMode'));
  });

  test('tennis', () => {
    const c = SPORTS.tennis.config;
    expect(c.firstToGames).toBe(webDefault('tennis', 'firstToGames'));
    // The web calls the tiebreak trigger tiebreakLegs; a set that reaches it
    // on both sides goes to a tiebreak, which is mobile's firstToGames.
    expect(c.firstToGames).toBe(webDefault('tennis', 'tiebreakLegs'));
  });

  test('badminton', () => {
    const c = SPORTS.badminton.config;
    expect(c.pointsToWin).toBe(webDefault('badminton', 'firstToPoints'));
    expect(c.gamesToWin).toBe(toWin(webDefault('badminton', 'bestOfGames')));
    // Web: `const winCap = state.firstToPoints + 9`.
    expect(c.capOffset).toBe(9);
    expect(resolveCap(c)).toBe(c.pointsToWin + 9);
  });

  test('pickleball', () => {
    const c = SPORTS.pickleball.config;
    expect(c.pointsToWin).toBe(webDefault('pickleball', 'firstToPoints'));
    expect(c.gamesToWin).toBe(toWin(webDefault('pickleball', 'bestOfGames')));
    // Web wins on `newScore - other > 1`, i.e. a two-point margin, uncapped.
    expect(c.winBy).toBe(2);
    expect(resolveCap(c)).toBeNull();
  });

  test('table tennis', () => {
    const c = SPORTS.tabletennis.config;
    expect(c.pointsToWin).toBe(webDefault('pingpong', 'firstToPoints'));
    // MATCH LENGTH IS THE STORE'S, NOT THE PACKAGE'S. `initialPingPongState`
    // says bestOfGames: 5, and mobile copied it — but nothing on the web ever
    // reads that object: stores/scoreboard.ts builds a legacy-only literal and
    // passes `state.bestOfGames`, which app/(home)/overlay-form.tsx leaves unset
    // for PingPong, so it takes the store's own default of 3. Mobile therefore
    // ran table tennis two games longer than the web did.
    expect(c.gamesToWin).toBe(toWin(storeDefault('bestOfGames')));
    expect(c.gamesToWin).toBe(2);
    expect(c.serveMode).toBe('alternate');
    expect(c.serveEvery).toBe(2);
  });
});

// Rules that are stated in prose in the web files rather than as a default, so
// they cannot be read out mechanically — pinned here against the behaviour.
describe('rules the web states only in prose', () => {
  test('table tennis switches serve every point once both reach match point', () => {
    // Web pingpong.ts: "Switch server when both players are at match point, or
    // every two points." So the serve is held for TWO points until 10-10, then
    // changes every point.
    const c = SPORTS.tabletennis.config;
    let st = createInitialState(c);
    // servingTeam is who serves NEXT, so the initial state is the server of
    // point 1 and the run structure reads from index 0.
    const seq = [st.servingTeam];
    for (let i = 0; i < 26; i++) {
      st = awardPoint(st, i % 2 ? 'B' : 'A', c); // alternate, so 10-10 arrives
      seq.push(st.servingTeam);
    }

    // Points 1-2 one server, 3-4 the other, up to the 20th point (10-10).
    for (let i = 0; i + 1 < 20; i += 2) {
      expect(seq[i]).toBe(seq[i + 1]);
    }
    // From 10-10 on, it changes every single point.
    for (let i = 20; i < seq.length - 1; i++) {
      expect(seq[i]).not.toBe(seq[i + 1]);
    }
  });

  test('badminton is capped, pickleball is not — both from the same engine', () => {
    expect(resolveCap(SPORTS.badminton.config)).toBe(30);
    expect(resolveCap(SPORTS.pickleball.config)).toBeNull();
  });
});

describe('every sport is completely wired', () => {
  test.each(['padel', 'tennis', 'badminton', 'pickleball', 'tabletennis'])('%s', id => {
    const s = SPORTS[id];
    expect(s).toBeTruthy();
    expect(s.engine).toBeTruthy();
    expect(s.config).toBeTruthy();
    expect(typeof s.label).toBe('string');
    expect(s.defaultScoreboardId).toBeTruthy();
  });
});
