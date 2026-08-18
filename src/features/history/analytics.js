/**
 * Dashboard analytics — pure aggregation over the match history.
 *
 * PURE, AND SEPARATE FROM THE SCREEN, for the same reason `commitPlacement` is:
 * this is the arithmetic behind numbers a club will read as fact, and a
 * miscount is invisible — a wrong total looks exactly like a right one. Pure
 * means it is tested without a renderer (`__tests__/history/analytics.test.js`).
 *
 * Everything here reads ONLY what `matches` actually stores (see
 * history/data.js#rowToMatch): sport, teamA/teamB, winner, durationSec,
 * streamedTo, endedAt. No metric is invented that the table cannot answer —
 * a dashboard that estimates is a dashboard nobody can act on.
 *
 * The whole module is defensive about junk rows, because this data spans every
 * version of the app that ever wrote to the table: a match saved before
 * `streamed_to` existed has null there, one from a crashed session can carry a
 * zero duration, and a row with no `endedAt` cannot be placed in time at all.
 * Those are skipped from the metric they break and counted in the ones they do
 * not, rather than being dropped wholesale or allowed to poison a total.
 */

/** Seconds → a short human duration: "4h 12m", "38m", "45s". */
export function formatDuration(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

/** A finite, non-negative duration, or 0 for the rows that carry nonsense. */
function durationOf(match) {
  const n = Number(match?.durationSec);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Count occurrences of a key across matches, as a sorted, non-empty list.
 *
 * Sorted by count and then by NAME, never left in Map insertion order: a
 * breakdown that reshuffles its own rows between two identical loads reads as
 * data changing when nothing did.
 */
function tally(matches, pick) {
  const counts = new Map();
  for (const m of matches) {
    const key = pick(m);
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({key, count}))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/**
 * Totals: how much has actually gone out.
 *
 * `streamed` is deliberately NOT the same as `matches`. A match scored with no
 * destination was still played, but it was never broadcast, and a dashboard
 * that calls those "streams" is overstating the one number a user might quote
 * to somebody else.
 */
export function streamingTotals(matches = []) {
  const list = Array.isArray(matches) ? matches : [];
  let totalSec = 0;
  let streamed = 0;
  for (const m of list) {
    totalSec += durationOf(m);
    if (m?.streamedTo) streamed += 1;
  }
  return {
    matches: list.length,
    streamed,
    totalSec,
    totalLabel: formatDuration(totalSec),
    // The average is over MATCHES WITH A DURATION, not over all of them: rows
    // that never recorded one would otherwise drag the mean toward zero and
    // make every session look shorter than it was.
    averageSec: (() => {
      const timed = list.filter(m => durationOf(m) > 0);
      return timed.length ? Math.round(totalSec / timed.length) : 0;
    })(),
  };
}

/** The most recent matches, newest first. Rows with no end time sort last. */
export function recentMatches(matches = [], limit = 5) {
  const list = Array.isArray(matches) ? [...matches] : [];
  list.sort((a, b) => {
    const ta = Date.parse(a?.endedAt ?? '') || 0;
    const tb = Date.parse(b?.endedAt ?? '') || 0;
    return tb - ta;
  });
  return list.slice(0, Math.max(0, limit));
}

/** Which sports get streamed, most first. */
export function sportBreakdown(matches = []) {
  return tally(Array.isArray(matches) ? matches : [], m => m?.sport);
}

/** Which destinations get streamed to, most first. Unstreamed rows are absent. */
export function destinationBreakdown(matches = []) {
  return tally(Array.isArray(matches) ? matches : [], m => m?.streamedTo);
}

/**
 * Win/loss per team.
 *
 * `winner` is stored as the winning team's NAME, so a team is only comparable
 * with itself if the name was typed the same way — matching is therefore
 * case- and whitespace-insensitive, with the first spelling seen kept for
 * display. It cannot fix "Ravens" vs "Ravens B", and should not try: that is a
 * different team as far as anyone reading this can tell.
 *
 * A match with no winner (abandoned, or saved before the column existed) counts
 * toward neither side's record but is not dropped — both teams still played it,
 * which is why `played` is tracked separately from wins + losses.
 */
export function teamRecords(matches = []) {
  const list = Array.isArray(matches) ? matches : [];
  const byKey = new Map();
  const norm = name => String(name ?? '').trim().toLowerCase();
  const touch = name => {
    const key = norm(name);
    if (!key) return null;
    if (!byKey.has(key)) {
      byKey.set(key, {team: String(name).trim(), played: 0, won: 0, lost: 0});
    }
    return byKey.get(key);
  };

  for (const m of list) {
    const a = touch(m?.teamA);
    const b = touch(m?.teamB);
    if (a) a.played += 1;
    if (b) b.played += 1;
    const winner = norm(m?.winner);
    if (!winner) continue;
    // A winner that matches neither side is a name that was edited after the
    // match was saved. Counting it as a win for nobody is the honest answer.
    if (a && norm(a.team) === winner) {
      a.won += 1;
      if (b) b.lost += 1;
    } else if (b && norm(b.team) === winner) {
      b.won += 1;
      if (a) a.lost += 1;
    }
  }

  return [...byKey.values()].sort(
    (x, y) => y.won - x.won || y.played - x.played || x.team.localeCompare(y.team),
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Streaming activity bucketed into recent WEEKS, oldest first.
 *
 * Weeks rather than days because of how this app is actually used: a club
 * streams on a match night, so seven daily bars are five empty ones and a
 * spike, which reads as "no activity" rather than as a weekly rhythm.
 *
 * Buckets are counted BACKWARD from `now` in 7-day blocks rather than snapped
 * to calendar weeks — the last bucket is always "the last seven days", which is
 * the question being asked. Snapping to Monday would make the newest bar a
 * partial week and show a fall that is only the calendar.
 *
 * `now` is injectable so the result is testable without freezing the clock.
 */
export function activityByWeek(matches = [], {weeks = 6, now = Date.now()} = {}) {
  const list = Array.isArray(matches) ? matches : [];
  const span = Math.max(1, weeks);
  const buckets = Array.from({length: span}, (_, i) => ({
    // Index 0 is the OLDEST bucket, so the array reads left to right as time.
    weeksAgo: span - 1 - i,
    count: 0,
    sec: 0,
  }));

  for (const m of list) {
    const at = Date.parse(m?.endedAt ?? '');
    if (!Number.isFinite(at)) continue;
    const age = now - at;
    // A row dated in the future (a device clock that was wrong) belongs in the
    // current bucket, not off the end of the array.
    const weeksAgo = Math.floor(Math.max(0, age) / (7 * DAY_MS));
    if (weeksAgo >= span) continue;
    const b = buckets[span - 1 - weeksAgo];
    b.count += 1;
    b.sec += durationOf(m);
  }
  return buckets;
}

/**
 * Destination split as fractions of the streamed total — for a single stacked
 * bar rather than a row of separate ones.
 *
 * Fractions are of the STREAMED matches, not of all of them, so the segments
 * fill the bar exactly; dividing by the total would leave a gap whose size is
 * "matches that never went out", which is not what a destination chart is
 * claiming to show.
 */
export function destinationShare(matches = []) {
  const rows = destinationBreakdown(matches);
  const total = rows.reduce((n, r) => n + r.count, 0);
  if (!total) return [];
  return rows.map(r => ({...r, fraction: r.count / total}));
}

/**
 * The ranges the analytics screen offers, mirroring the design's 7D/30D/90D.
 * `days` is what everything below actually filters on.
 */
export const RANGES = [
  {id: '7D', label: '7D', days: 7, word: '7 days'},
  {id: '30D', label: '30D', days: 30, word: '30 days'},
  {id: '90D', label: '90D', days: 90, word: '90 days'},
];

export function rangeById(id) {
  return RANGES.find(r => r.id === id) ?? RANGES[1];
}

/** Matches whose end date falls inside the last `days`. */
export function withinRange(matches = [], {days = 30, now = Date.now()} = {}) {
  const from = now - days * DAY_MS;
  return (Array.isArray(matches) ? matches : []).filter(m => {
    const at = Date.parse(m?.endedAt ?? '');
    return Number.isFinite(at) && at >= from && at <= now;
  });
}

/**
 * This period against the one before it — the design's "+3 vs prior".
 *
 * The prior window is the SAME LENGTH, immediately before: comparing seven days
 * against a calendar month would make every delta meaningless. A period with no
 * predecessor reports no delta at all rather than "+100%", which is what
 * dividing by zero would otherwise claim about a club's first week.
 */
export function periodDelta(matches = [], {days = 30, now = Date.now()} = {}) {
  const list = Array.isArray(matches) ? matches : [];
  const at = m => Date.parse(m?.endedAt ?? '');
  const from = now - days * DAY_MS;
  const priorFrom = from - days * DAY_MS;
  let current = 0;
  let prior = 0;
  for (const m of list) {
    const t = at(m);
    if (!Number.isFinite(t)) continue;
    if (t >= from && t <= now) current += 1;
    else if (t >= priorFrom && t < from) prior += 1;
  }
  const diff = current - prior;
  return {
    current,
    prior,
    diff,
    // Worded, not a percentage: with counts this small ("2 streams up from 1")
    // a percentage is both louder and less informative than the number itself.
    label: prior === 0 ? null : `${diff >= 0 ? '+' : ''}${diff} vs prior`,
  };
}

/**
 * Per-destination stats for the platform rows: count, time and the averages.
 *
 * `share` is of the STREAMED total so the bars fill their track exactly — see
 * destinationShare for why that is not the same as a share of all matches.
 */
export function destinationStats(matches = []) {
  const list = Array.isArray(matches) ? matches : [];
  const byKey = new Map();
  for (const m of list) {
    const key = m?.streamedTo;
    if (!key) continue;
    if (!byKey.has(key)) byKey.set(key, {key, count: 0, sec: 0});
    const row = byKey.get(key);
    row.count += 1;
    row.sec += durationOf(m);
  }
  const rows = [...byKey.values()];
  const total = rows.reduce((n, r) => n + r.count, 0) || 1;
  return rows
    .map(r => ({
      ...r,
      share: Math.round((r.count / total) * 100),
      avgSec: r.count ? Math.round(r.sec / r.count) : 0,
    }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/**
 * A count per day across the range, oldest first — the series behind the chart.
 *
 * Buckets are whole days counted back from `now`, so the last point is always
 * today. Ninety points on a phone-width chart is finer than the eye can read,
 * but the curve is what carries the shape and the peak is what gets labelled.
 */
export function dailySeries(matches = [], {days = 30, now = Date.now()} = {}) {
  const buckets = Array.from({length: Math.max(1, days)}, () => 0);
  for (const m of Array.isArray(matches) ? matches : []) {
    const at = Date.parse(m?.endedAt ?? '');
    if (!Number.isFinite(at)) continue;
    const daysAgo = Math.floor(Math.max(0, now - at) / DAY_MS);
    if (daysAgo >= buckets.length) continue;
    buckets[buckets.length - 1 - daysAgo] += 1;
  }
  return buckets;
}

/** "Ravens vs Hawks", falling back to whichever side has a name. */
export function matchTitle(m) {
  const a = String(m?.teamA ?? '').trim();
  const b = String(m?.teamB ?? '').trim();
  if (a && b) return `${a} vs ${b}`;
  return a || b || 'Match';
}

/** Sport and destination — the two facts a match row does not already show. */
export function matchSubtitle(m) {
  const parts = [];
  if (m?.sport) parts.push(m.sport);
  if (m?.streamedTo) parts.push(m.streamedTo);
  return parts.join(' · ') || 'Not streamed';
}

/** Everything the dashboard needs, from one pass over the same list. */
export function buildDashboard(matches = [], {recentLimit = 5, teamLimit = 5} = {}) {
  return {
    totals: streamingTotals(matches),
    recent: recentMatches(matches, recentLimit),
    sports: sportBreakdown(matches),
    destinations: destinationBreakdown(matches),
    teams: teamRecords(matches).slice(0, Math.max(0, teamLimit)),
  };
}
