import {
  deriveNotice,
  resolveNotice,
  MANUAL_NOTICES,
  manualNotices,
  breakPointLabel,
} from '../../src/features/streaming/scoring/notice';
import {overlayStackHash} from '../../src/features/streaming/overlays/stackHash';

describe('deriveNotice — what the match implies', () => {
  test('a quiet match announces nothing', () => {
    expect(deriveNotice({})).toBeNull();
    expect(deriveNotice({criticalPoint: null})).toBeNull();
  });

  test('critical points map to the web wording', () => {
    expect(deriveNotice({criticalPoint: {type: 'matchPoint'}})).toBe('Match Point');
    expect(deriveNotice({criticalPoint: {type: 'goldenPoint'}})).toBe('Golden Point');
    expect(deriveNotice({criticalPoint: {type: 'starPoint'}})).toBe('Star Point');
    // The two sports spell this one differently on the web and mobile follows:
    // padel's engine emits 'Breakpoint', the rewritten tennis engine emits
    // 'Break Point' to match the wording its remote's button already used.
    expect(deriveNotice({criticalPoint: {type: 'breakPoint'}})).toBe('Breakpoint');
    expect(deriveNotice({criticalPoint: {type: 'breakPoint'}, sport: 'padel'})).toBe('Breakpoint');
    expect(deriveNotice({criticalPoint: {type: 'breakPoint'}, sport: 'tennis'})).toBe('Break Point');
  });

  test('the middle tier follows the sport — sets for tennis, games for rally', () => {
    expect(deriveNotice({criticalPoint: {type: 'setPoint'}})).toBe('Set Point');
    expect(deriveNotice({criticalPoint: {type: 'setPoint'}, isRally: true})).toBe('Game Point');
  });

  test('a tiebreak announces itself when nothing more urgent is happening', () => {
    expect(deriveNotice({inTiebreak: true})).toBe('Tiebreak');
  });

  // The ordering is the point of the function: without it the winning point of
  // a match would still read "Match Point" after the match was over.
  test('a decided match outranks every look-ahead', () => {
    expect(
      deriveNotice({matchOver: true, criticalPoint: {type: 'matchPoint'}, inTiebreak: true}),
    ).toBe('Match Over');
  });

  test('match point outranks a set point', () => {
    expect(deriveNotice({criticalPoint: {type: 'matchPoint'}, inTiebreak: true})).toBe(
      'Match Point',
    );
  });

  test('a break point inside a tiebreak reads as the tiebreak', () => {
    // There is no serve to break in a tiebreak.
    expect(deriveNotice({criticalPoint: {type: 'breakPoint'}, inTiebreak: true})).toBe('Tiebreak');
  });
});

describe('resolveNotice — what actually goes on air', () => {
  test('the automatic notice shows when there is no manual one', () => {
    expect(resolveNotice({auto: 'Match Point'})).toEqual({
      notice: 'Match Point',
      showNotice: true,
    });
  });

  test('a manual pick latches over the automatic one', () => {
    expect(resolveNotice({manual: 'Tiebreak', auto: 'Match Point'})).toEqual({
      notice: 'Tiebreak',
      showNotice: true,
    });
  });

  test('clearing the manual pick hands control back to the match', () => {
    expect(resolveNotice({manual: null, auto: 'Set Point'}).notice).toBe('Set Point');
  });

  test('nothing to say means the banner is hidden, not blank on screen', () => {
    expect(resolveNotice({auto: null})).toEqual({notice: '', showNotice: false});
  });

  test('muting keeps everything off air, manual pick included', () => {
    expect(resolveNotice({manual: 'Match Over', auto: 'Match Point', muted: true})).toEqual({
      notice: '',
      showNotice: false,
    });
  });

  test('the manual options are the ones the web remotes offer', () => {
    expect(MANUAL_NOTICES).toContain('Tiebreak');
    expect(MANUAL_NOTICES).toContain('Match Point');
    // The manual chips must use the same spelling the engine would, or the
    // operator's pick reads differently from the banner it replaces.
    expect(manualNotices('tennis')).toContain('Break Point');
    expect(manualNotices('tennis')).not.toContain('Breakpoint');
    expect(manualNotices('padel')).toContain('Breakpoint');
    expect(breakPointLabel('badminton')).toBe('Breakpoint');
  });
});

// A notice that does not change the capture hash never reaches the stream —
// the compositor would treat the frame as unchanged and skip the re-capture.
describe('the banner invalidates the composited frame', () => {
  const stack = [{instanceId: 'a', catalogId: 'tennis-blue', visible: true, position: 'bottom-left'}];
  const base = {teamA: 'A', teamB: 'B', display: {}, score: {}};

  test('showing a notice changes the hash', () => {
    const off = overlayStackHash(stack, base);
    const on = overlayStackHash(stack, {...base, notice: 'Match Point', showNotice: true});
    expect(on).not.toBe(off);
  });

  test('changing the notice text changes the hash', () => {
    const a = overlayStackHash(stack, {...base, notice: 'Match Point', showNotice: true});
    const b = overlayStackHash(stack, {...base, notice: 'Tiebreak', showNotice: true});
    expect(a).not.toBe(b);
  });

  test('hiding it again changes the hash back', () => {
    const off = overlayStackHash(stack, base);
    const on = overlayStackHash(stack, {...base, notice: 'Tiebreak', showNotice: true});
    expect(overlayStackHash(stack, {...base, notice: '', showNotice: false})).toBe(off);
    expect(on).not.toBe(off);
  });
});

/**
 * Star-point mode counts its deuces out loud. Mobile tracked `deuceCount` for
 * the deciding Star Point but never announced the first two, so two of the
 * web's seven notices ("Deuce 1", "Deuce 2") never went to air.
 */
describe('star-point deuce notices', () => {
  test('the first two deuces are announced by ordinal', () => {
    expect(deriveNotice({starDeuce: 1})).toBe('Deuce 1');
    expect(deriveNotice({starDeuce: 2})).toBe('Deuce 2');
  });

  test('no ordinal, no notice — a standard deuce is silent, as on the web', () => {
    expect(deriveNotice({starDeuce: null})).toBeNull();
    expect(deriveNotice({})).toBeNull();
  });

  test('a more urgent state still wins', () => {
    // The deciding deuce announces Star Point through criticalPoint, and a
    // deuce that is also match point announces the match point.
    expect(deriveNotice({starDeuce: 2, criticalPoint: {type: 'matchPoint'}})).toBe(
      'Match Point',
    );
    expect(deriveNotice({starDeuce: 2, criticalPoint: {type: 'starPoint'}})).toBe(
      'Star Point',
    );
    expect(deriveNotice({starDeuce: 1, matchOver: true})).toBe('Match Over');
  });

  test('it does not mask a tiebreak', () => {
    expect(deriveNotice({starDeuce: null, inTiebreak: true})).toBe('Tiebreak');
  });
});
