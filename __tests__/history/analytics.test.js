import {
  activityByWeek,
  dailySeries,
  destinationStats,
  periodDelta,
  rangeById,
  withinRange,
  buildDashboard,
  destinationShare,
  matchSubtitle,
  matchTitle,
  destinationBreakdown,
  formatDuration,
  recentMatches,
  sportBreakdown,
  streamingTotals,
  teamRecords,
} from '../../src/features/history/analytics';

// The dashboard states things a club will repeat to somebody else ("we streamed
// forty matches"), and a miscount is invisible — a wrong total looks exactly
// like a right one. These cover the shapes real history actually contains:
// rows from older app versions with missing columns, abandoned matches, and
// team names typed inconsistently.

const match = (over = {}) => ({
  sport: 'padel',
  teamA: 'Ravens',
  teamB: 'Hawks',
  winner: 'Ravens',
  durationSec: 600,
  streamedTo: 'youtube',
  endedAt: '2026-08-01T10:00:00.000Z',
  ...over,
});

describe('formatDuration', () => {
  test('drops the minutes when there are none, rather than saying "4h 0m"', () => {
    expect(formatDuration(4 * 3600)).toBe('4h');
    expect(formatDuration(4 * 3600 + 12 * 60)).toBe('4h 12m');
  });

  test('falls through to minutes, then to seconds', () => {
    expect(formatDuration(38 * 60)).toBe('38m');
    expect(formatDuration(45)).toBe('45s');
  });

  test('junk and negatives read as nothing, never as NaN on a dashboard', () => {
    expect(formatDuration(undefined)).toBe('0s');
    expect(formatDuration(-90)).toBe('0s');
    expect(formatDuration('nope')).toBe('0s');
  });
});

describe('streamingTotals', () => {
  test('counts matches and hours from the rows that carry them', () => {
    const t = streamingTotals([match(), match({durationSec: 1200})]);
    expect(t.matches).toBe(2);
    expect(t.totalSec).toBe(1800);
    expect(t.totalLabel).toBe('30m');
  });

  // The one number most likely to be quoted out loud, so it must not count a
  // match that was scored but never broadcast.
  test('"streamed" excludes matches with no destination', () => {
    const t = streamingTotals([match(), match({streamedTo: null})]);
    expect(t.matches).toBe(2);
    expect(t.streamed).toBe(1);
  });

  // Otherwise a crashed session that saved 0 drags the mean down and makes
  // every session look shorter than it was.
  test('the average is over timed matches only', () => {
    const t = streamingTotals([match({durationSec: 600}), match({durationSec: 0})]);
    expect(t.averageSec).toBe(600);
  });

  test('an empty history totals to zero rather than dividing by it', () => {
    const t = streamingTotals([]);
    expect(t).toMatchObject({matches: 0, streamed: 0, totalSec: 0, averageSec: 0});
  });
});

describe('recentMatches', () => {
  test('newest first, whatever order the rows arrive in', () => {
    const older = match({endedAt: '2026-07-01T10:00:00.000Z', teamA: 'Old'});
    const newer = match({endedAt: '2026-08-01T10:00:00.000Z', teamA: 'New'});
    expect(recentMatches([older, newer], 2).map(m => m.teamA)).toEqual(['New', 'Old']);
  });

  test('rows with no end time sort last instead of jumping to the top', () => {
    const dated = match({endedAt: '2026-07-01T10:00:00.000Z', teamA: 'Dated'});
    const undated = match({endedAt: null, teamA: 'Undated'});
    expect(recentMatches([undated, dated], 2).map(m => m.teamA)).toEqual(['Dated', 'Undated']);
  });
});

describe('breakdowns', () => {
  test('sports are counted and ordered by frequency', () => {
    const list = [match({sport: 'padel'}), match({sport: 'tennis'}), match({sport: 'padel'})];
    expect(sportBreakdown(list)).toEqual([
      {key: 'padel', count: 2},
      {key: 'tennis', count: 1},
    ]);
  });

  // Insertion order would let two identical loads render different rows.
  test('ties break by name, so the order is stable between loads', () => {
    const list = [match({sport: 'tennis'}), match({sport: 'padel'})];
    expect(sportBreakdown(list).map(s => s.key)).toEqual(['padel', 'tennis']);
  });

  test('destinations skip the matches that never went out', () => {
    const list = [match({streamedTo: 'youtube'}), match({streamedTo: null})];
    expect(destinationBreakdown(list)).toEqual([{key: 'youtube', count: 1}]);
  });
});

describe('teamRecords', () => {
  test('a win for one side is a loss for the other', () => {
    const [ravens, hawks] = teamRecords([match()]);
    expect(ravens).toMatchObject({team: 'Ravens', played: 1, won: 1, lost: 0});
    expect(hawks).toMatchObject({team: 'Hawks', played: 1, won: 0, lost: 1});
  });

  // Names are typed by hand, match after match.
  test('the same team spelled differently is still one team', () => {
    const list = [match({teamA: 'Ravens', winner: 'Ravens'}), match({teamA: ' ravens ', winner: 'ravens'})];
    const ravens = teamRecords(list).find(r => r.team.toLowerCase() === 'ravens');
    expect(ravens).toMatchObject({played: 2, won: 2});
  });

  // Abandoned, or saved before the column existed. Both sides still played it.
  test('a match with no winner counts as played for both and won by neither', () => {
    const [a, b] = teamRecords([match({winner: null})]);
    expect(a).toMatchObject({played: 1, won: 0, lost: 0});
    expect(b).toMatchObject({played: 1, won: 0, lost: 0});
  });

  // The name was edited after the match was saved.
  test('a winner matching neither side is a win for nobody', () => {
    const records = teamRecords([match({winner: 'Someone Else'})]);
    expect(records.every(r => r.won === 0 && r.lost === 0)).toBe(true);
    expect(records.every(r => r.played === 1)).toBe(true);
  });

  test('a blank team name is not a team', () => {
    expect(teamRecords([match({teamA: '', teamB: '   '})])).toEqual([]);
  });
});

describe('activityByWeek', () => {
  const NOW = Date.parse('2026-08-20T12:00:00.000Z');
  const daysAgo = n => new Date(NOW - n * 24 * 60 * 60 * 1000).toISOString();

  test('reads oldest first, so the array is time left to right', () => {
    const b = activityByWeek([], {weeks: 4, now: NOW});
    expect(b.map(x => x.weeksAgo)).toEqual([3, 2, 1, 0]);
  });

  test('a match lands in the bucket its age puts it in', () => {
    const list = [
      match({endedAt: daysAgo(1)}),   // this week
      match({endedAt: daysAgo(3)}),   // this week
      match({endedAt: daysAgo(9)}),   // one week ago
      match({endedAt: daysAgo(20)}),  // two weeks ago
    ];
    expect(activityByWeek(list, {weeks: 4, now: NOW}).map(b => b.count)).toEqual([0, 1, 1, 2]);
  });

  test('anything older than the window is left out, not piled into the first bar', () => {
    const list = [match({endedAt: daysAgo(200)}), match({endedAt: daysAgo(1)})];
    expect(activityByWeek(list, {weeks: 4, now: NOW}).map(b => b.count)).toEqual([0, 0, 0, 1]);
  });

  // A device whose clock was wrong writes a row dated ahead of now.
  test('a future-dated row lands in the current bucket rather than off the end', () => {
    const list = [match({endedAt: new Date(NOW + 5 * 24 * 60 * 60 * 1000).toISOString()})];
    expect(activityByWeek(list, {weeks: 3, now: NOW}).map(b => b.count)).toEqual([0, 0, 1]);
  });

  test('duration is summed per bucket alongside the count', () => {
    const list = [match({endedAt: daysAgo(1), durationSec: 600}), match({endedAt: daysAgo(2), durationSec: 300})];
    expect(activityByWeek(list, {weeks: 2, now: NOW}).at(-1)).toMatchObject({count: 2, sec: 900});
  });

  test('undated rows are skipped rather than counted as recent', () => {
    expect(activityByWeek([match({endedAt: null})], {weeks: 2, now: NOW}).map(b => b.count)).toEqual([0, 0]);
  });
});

describe('destinationShare', () => {
  // Fractions of the STREAMED total, so a stacked bar fills exactly.
  test('segments sum to the whole bar', () => {
    const list = [
      match({streamedTo: 'youtube'}),
      match({streamedTo: 'youtube'}),
      match({streamedTo: 'twitch'}),
      match({streamedTo: null}),
    ];
    const share = destinationShare(list);
    expect(share.map(s => s.key)).toEqual(['youtube', 'twitch']);
    expect(share.reduce((n, s) => n + s.fraction, 0)).toBeCloseTo(1);
  });

  test('nothing streamed means no bar at all, not a divide by zero', () => {
    expect(destinationShare([match({streamedTo: null})])).toEqual([]);
  });
});

describe('ranges', () => {
  const NOW = Date.parse('2026-08-20T12:00:00.000Z');
  const daysAgo = n => new Date(NOW - n * 24 * 60 * 60 * 1000).toISOString();

  test('an unknown range id falls back rather than returning undefined', () => {
    expect(rangeById('nope').days).toBe(30);
    expect(rangeById('7D').days).toBe(7);
  });

  test('the window keeps what is inside it and drops what is not', () => {
    const list = [match({endedAt: daysAgo(2)}), match({endedAt: daysAgo(40)})];
    expect(withinRange(list, {days: 7, now: NOW})).toHaveLength(1);
    expect(withinRange(list, {days: 90, now: NOW})).toHaveLength(2);
  });
});

describe('periodDelta', () => {
  const NOW = Date.parse('2026-08-20T12:00:00.000Z');
  const daysAgo = n => new Date(NOW - n * 24 * 60 * 60 * 1000).toISOString();

  test('compares against the same length of time immediately before', () => {
    const list = [
      match({endedAt: daysAgo(1)}), match({endedAt: daysAgo(3)}), match({endedAt: daysAgo(5)}),
      match({endedAt: daysAgo(9)}),
    ];
    expect(periodDelta(list, {days: 7, now: NOW})).toMatchObject({current: 3, prior: 1, diff: 2});
  });

  // A club's first week has no predecessor; "+100%" would be a claim about
  // nothing.
  test('no prior period means no delta, not an infinite one', () => {
    const list = [match({endedAt: daysAgo(1)})];
    expect(periodDelta(list, {days: 7, now: NOW}).label).toBeNull();
  });

  test('a fall is worded as a fall', () => {
    const list = [match({endedAt: daysAgo(9)}), match({endedAt: daysAgo(10)})];
    expect(periodDelta(list, {days: 7, now: NOW}).label).toBe('-2 vs prior');
  });
});

describe('destinationStats', () => {
  test('counts, shares and averages per platform, busiest first', () => {
    const list = [
      match({streamedTo: 'youtube', durationSec: 600}),
      match({streamedTo: 'youtube', durationSec: 200}),
      match({streamedTo: 'twitch', durationSec: 300}),
      match({streamedTo: null}),
    ];
    const [yt, tw] = destinationStats(list);
    expect(yt).toMatchObject({key: 'youtube', count: 2, sec: 800, share: 67, avgSec: 400});
    expect(tw).toMatchObject({key: 'twitch', count: 1, share: 33});
  });

  test('nothing streamed is no rows, not a row of zeroes', () => {
    expect(destinationStats([match({streamedTo: null})])).toEqual([]);
  });
});

describe('dailySeries', () => {
  const NOW = Date.parse('2026-08-20T12:00:00.000Z');
  const daysAgo = n => new Date(NOW - n * 24 * 60 * 60 * 1000).toISOString();

  test('one bucket per day, oldest first, today last', () => {
    const list = [match({endedAt: daysAgo(0)}), match({endedAt: daysAgo(0)}), match({endedAt: daysAgo(2)})];
    expect(dailySeries(list, {days: 4, now: NOW})).toEqual([0, 1, 0, 2]);
  });

  test('older than the window does not fold into the first day', () => {
    expect(dailySeries([match({endedAt: daysAgo(99)})], {days: 4, now: NOW})).toEqual([0, 0, 0, 0]);
  });
});

describe('match labels', () => {
  test('both sides named reads as a fixture', () => {
    expect(matchTitle({teamA: 'Ravens', teamB: 'Hawks'})).toBe('Ravens vs Hawks');
  });

  // Saved from a quick start where only one side was ever typed.
  test('one side named still names the match rather than saying "vs"', () => {
    expect(matchTitle({teamA: 'Ravens', teamB: '  '})).toBe('Ravens');
    expect(matchTitle({})).toBe('Match');
  });

  test('the subtitle says where it went, or that it did not go', () => {
    expect(matchSubtitle({sport: 'padel', streamedTo: 'youtube'})).toBe('padel · youtube');
    expect(matchSubtitle({sport: 'padel'})).toBe('padel');
    expect(matchSubtitle({})).toBe('Not streamed');
  });
});

describe('buildDashboard', () => {
  test('one pass answers every section, and honours the limits', () => {
    const list = [
      match({teamA: 'A', teamB: 'B', winner: 'A', endedAt: '2026-08-03T10:00:00.000Z'}),
      match({teamA: 'C', teamB: 'D', winner: 'C', endedAt: '2026-08-02T10:00:00.000Z', sport: 'tennis'}),
      match({teamA: 'E', teamB: 'F', winner: 'E', endedAt: '2026-08-01T10:00:00.000Z', streamedTo: 'twitch'}),
    ];
    const d = buildDashboard(list, {recentLimit: 2, teamLimit: 3});
    expect(d.totals.matches).toBe(3);
    expect(d.recent).toHaveLength(2);
    expect(d.recent[0].teamA).toBe('A');
    expect(d.sports.map(s => s.key)).toEqual(['padel', 'tennis']);
    expect(d.destinations.map(s => s.key)).toEqual(['youtube', 'twitch']);
    expect(d.teams).toHaveLength(3);
  });

  test('an empty history produces empty sections, not a crash', () => {
    const d = buildDashboard([]);
    expect(d.totals.matches).toBe(0);
    expect(d.recent).toEqual([]);
    expect(d.sports).toEqual([]);
    expect(d.destinations).toEqual([]);
    expect(d.teams).toEqual([]);
  });
});
