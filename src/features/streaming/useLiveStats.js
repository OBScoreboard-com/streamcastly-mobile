import {useEffect, useState} from 'react';
import {fetchLiveStats, videoIdFromWatchUrl} from './youtubeLive';

// Concurrent viewers / likes for the live HUD (YouTube only — Twitch's
// equivalent needs a different scope set; it reports null and the HUD hides).
// Polled at 30s: audience numbers move slowly and each poll costs quota.
const POLL_MS = 30_000;

export default function useLiveStats({platform, watchUrl, enabled}) {
  const [stats, setStats] = useState(null); // {viewers, likes, views} | null

  // New broadcast, new numbers. Deliberately NOT reset when polling stops —
  // the end-of-stream summary shows the last reading.
  useEffect(() => {
    setStats(null);
  }, [watchUrl]);

  useEffect(() => {
    if (!enabled || platform !== 'youtube') return undefined;
    const videoId = videoIdFromWatchUrl(watchUrl);
    if (!videoId) return undefined;
    let alive = true;
    let timer = null;
    const poll = async () => {
      try {
        const s = await fetchLiveStats(videoId);
        if (alive && s) setStats(s);
      } catch {
        // Stats are decoration; a failed poll just tries again next tick.
      }
      if (alive) timer = setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [enabled, platform, watchUrl]);

  return stats;
}
