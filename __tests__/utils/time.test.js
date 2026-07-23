import {timeAgo} from '../../src/utils/time';

const NOW = new Date('2026-07-20T12:00:00Z');
const ago = seconds => new Date(NOW.getTime() - seconds * 1000).toISOString();

describe('timeAgo', () => {
  test('returns null for missing or unparseable values', () => {
    expect(timeAgo(null)).toBeNull();
    expect(timeAgo(undefined)).toBeNull();
    expect(timeAgo('not-a-date', NOW)).toBeNull();
  });

  test('very recent times read as "just now"', () => {
    expect(timeAgo(ago(3), NOW)).toBe('just now');
    expect(timeAgo(ago(44), NOW)).toBe('just now');
  });

  test('minutes, hours, days', () => {
    expect(timeAgo(ago(60), NOW)).toBe('1 minute ago');
    expect(timeAgo(ago(300), NOW)).toBe('5 minutes ago');
    expect(timeAgo(ago(3600), NOW)).toBe('1 hour ago');
    expect(timeAgo(ago(3600 * 5), NOW)).toBe('5 hours ago');
    expect(timeAgo(ago(86400), NOW)).toBe('1 day ago');
    expect(timeAgo(ago(86400 * 3), NOW)).toBe('3 days ago');
  });

  test('weeks, months, years', () => {
    expect(timeAgo(ago(604800), NOW)).toBe('1 week ago');
    expect(timeAgo(ago(604800 * 3), NOW)).toBe('3 weeks ago');
    expect(timeAgo(ago(2592000 * 2), NOW)).toBe('2 months ago');
    expect(timeAgo(ago(31536000 * 2), NOW)).toBe('2 years ago');
  });

  test('future timestamps (clock skew) degrade to "just now"', () => {
    const future = new Date(NOW.getTime() + 60_000).toISOString();
    expect(timeAgo(future, NOW)).toBe('just now');
  });

  test('accepts Date and epoch-ms inputs', () => {
    expect(timeAgo(new Date(NOW.getTime() - 7200_000), NOW)).toBe('2 hours ago');
    expect(timeAgo(NOW.getTime() - 7200_000, NOW)).toBe('2 hours ago');
  });
});
