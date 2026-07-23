// Human-readable relative timestamps ("2 hours ago", "3 days ago").
// Used on stream cards for created / last-streamed lines.

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;
const WEEK = 604800;
const MONTH = 2592000; // 30 days
const YEAR = 31536000;

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/**
 * @param {string|number|Date} value - ISO string, epoch ms, or Date
 * @param {Date} [now] - injectable for tests
 * @returns {string|null} e.g. "just now", "5 minutes ago", "3 days ago"
 */
export function timeAgo(value, now = new Date()) {
  if (!value) return null;
  const then = value instanceof Date ? value : new Date(value);
  const ms = then.getTime();
  if (Number.isNaN(ms)) return null;

  const secs = Math.floor((now.getTime() - ms) / 1000);
  if (secs < 0) return 'just now'; // clock skew — don't say "in 3 minutes"
  if (secs < 45) return 'just now';
  if (secs < HOUR) return `${plural(Math.round(secs / MINUTE), 'minute')} ago`;
  if (secs < DAY) return `${plural(Math.round(secs / HOUR), 'hour')} ago`;
  if (secs < WEEK) return `${plural(Math.round(secs / DAY), 'day')} ago`;
  if (secs < MONTH) return `${plural(Math.round(secs / WEEK), 'week')} ago`;
  if (secs < YEAR) return `${plural(Math.round(secs / MONTH), 'month')} ago`;
  return `${plural(Math.round(secs / YEAR), 'year')} ago`;
}
