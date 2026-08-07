import {
  scoringOverrides,
  matchLengthKey,
  formatControls,
  formatValue,
  getSport,
  SPORTS,
} from '../../src/features/streaming/scoring';

const ALL = ['padel', 'tennis', 'badminton', 'pickleball', 'tabletennis'];

/** The config a stream would actually run with. */
const resolve = (sport, params) => {
  const meta = getSport(sport);
  return meta.engine.defaultConfig({...meta.config, ...scoringOverrides(params, sport)});
};

/**
 * Match length is stored under a different key per engine — `setsToWin` for
 * tennis-style, `gamesToWin` for rally. The editor writes the flat `setsToWin`
 * for every sport, so "Best of 5" silently did nothing for badminton,
 * pickleball and table tennis: they kept their default length with no error and
 * no visible clue.
 */
describe('match length reaches every sport', () => {
  test('the key follows the engine', () => {
    expect(matchLengthKey('padel')).toBe('setsToWin');
    expect(matchLengthKey('tennis')).toBe('setsToWin');
    for (const s of ['badminton', 'pickleball', 'tabletennis']) {
      expect(matchLengthKey(s)).toBe('gamesToWin');
    }
  });

  test.each(ALL)('%s honours a Best-of-5 pick', sport => {
    const cfg = resolve(sport, {setsToWin: 3});
    expect(cfg[matchLengthKey(sport)]).toBe(3);
  });

  test.each(ALL)('%s honours a Best-of-1 pick', sport => {
    const cfg = resolve(sport, {setsToWin: 1});
    expect(cfg[matchLengthKey(sport)]).toBe(1);
  });

  test.each(ALL)('%s keeps its own default when nothing is chosen', sport => {
    const cfg = resolve(sport, {});
    expect(cfg[matchLengthKey(sport)]).toBe(SPORTS[sport].config[matchLengthKey(sport)]);
  });

  test('a stream that stored the other engine’s key still counts', () => {
    // e.g. saved before this routing existed, or after a sport change.
    expect(resolve('badminton', {scoringConfig: {setsToWin: 3}}).gamesToWin).toBe(3);
    expect(resolve('padel', {scoringConfig: {gamesToWin: 3}}).setsToWin).toBe(3);
  });

  test('an explicit config still beats the legacy flat param', () => {
    expect(resolve('badminton', {scoringConfig: {gamesToWin: 2}, setsToWin: 3}).gamesToWin).toBe(2);
  });
});

/**
 * The editor used to offer one two-way Advantage/Golden switch for every sport,
 * so padel's STAR mode was unreachable and nothing else about the format could
 * be changed at all. These mirror the web's per-sport settings panels.
 */
describe('formatControls mirror the web’s per-sport panels', () => {
  test('padel offers all three point modes, including Star', () => {
    const mode = formatControls('padel').find(c => c.key === 'pointMode');
    expect(mode).toBeTruthy();
    expect(mode.options.map(o => o.value)).toEqual(['standard', 'golden', 'star']);
    expect(mode.options.map(o => o.label)).toEqual(['Standard', 'Golden', 'Star']);
  });

  test('tennis chooses between a tiebreak set and an advantage set', () => {
    const dec = formatControls('tennis').find(c => c.key === 'tiebreak');
    expect(dec.options.map(o => o.label)).toEqual(['Tiebreak Game', 'Advantage Game']);
  });

  test('padel and tennis can change set length and tiebreak length', () => {
    for (const sport of ['padel', 'tennis']) {
      const keys = formatControls(sport).map(c => c.key);
      expect(keys).toContain('firstToGames');
      expect(keys).toContain('tiebreakTo');
    }
  });

  test('the rally sports set their points per game', () => {
    for (const sport of ['badminton', 'pickleball', 'tabletennis']) {
      const pts = formatControls(sport).find(c => c.key === 'pointsToWin');
      expect(pts).toBeTruthy();
      expect(pts.options.map(o => o.value)).toContain(SPORTS[sport].config.pointsToWin);
    }
  });

  test('every control names a key its own engine actually reads', () => {
    for (const sport of ALL) {
      for (const c of formatControls(sport)) {
        const before = formatValue(sport, {}, c.key);
        const other = c.options.map(o => o.value).find(v => v !== before);
        // Setting it through the same path the editor uses must change the
        // resolved config — otherwise the control is decorative.
        expect(formatValue(sport, {[c.key]: other}, c.key)).toBe(other);
      }
    }
  });

  test('formatValue falls back to the sport default', () => {
    expect(formatValue('padel', {}, 'firstToGames')).toBe(6);
    expect(formatValue('badminton', {}, 'pointsToWin')).toBe(21);
    expect(formatValue('tabletennis', {}, 'pointsToWin')).toBe(11);
  });

  test('common streams have no sport controls', () => {
    expect(formatControls(null)).toEqual([]);
    expect(formatControls('nonsense')).toEqual([]);
  });
});

// The chosen format has to actually change how a match plays, not just persist.
describe('the controls change real behaviour', () => {
  test('star mode reaches the engine', () => {
    expect(resolve('padel', {scoringConfig: {pointMode: 'star'}}).pointMode).toBe('star');
  });

  test('turning the tiebreak off gives an advantage set', () => {
    expect(resolve('tennis', {scoringConfig: {tiebreak: false}}).tiebreak).toBe(false);
  });

  test('a shorter badminton game re-derives its cap', () => {
    // The cap is pointsToWin + 9, so it must move with the points.
    const cfg = resolve('badminton', {scoringConfig: {pointsToWin: 11}});
    expect(cfg.pointsToWin).toBe(11);
    expect(cfg.capOffset).toBe(9);
  });
});
