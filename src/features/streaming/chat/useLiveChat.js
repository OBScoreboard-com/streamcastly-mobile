import {useCallback, useEffect, useState} from 'react';
import {getLiveChatId, fetchLiveChatMessages} from '../youtubeLive';
import {getConnection} from '../connections';

// Operator-facing live chat, one hook for both platforms:
//
//   youtube — REST polling. The broadcast id is recovered from the watch URL
//             (?v=...), the active liveChatId is resolved once the broadcast
//             is actually live (retried while it isn't), then messages are
//             polled at the interval THE API REQUESTS (pollingIntervalMillis,
//             floored — chat costs YouTube API quota, so never poll faster
//             than asked).
//   twitch  — anonymous read-only IRC over WebSocket (justinfan login, no
//             scopes needed). Tags capability gives display names + colours.
//
// The hook is silent about failures by design: chat is a companion surface on
// the live console, and a chat hiccup must never look like a stream problem.

const MAX_MESSAGES = 60;
const YT_CHAT_ID_RETRY_MS = 10_000;
const YT_MIN_POLL_MS = 5_000;
const TWITCH_IRC_URL = 'wss://irc-ws.chat.twitch.tv:443';

function videoIdFromWatchUrl(watchUrl) {
  const m = String(watchUrl || '').match(/[?&]v=([\w-]+)/);
  return m ? m[1] : null;
}

// Minimal IRC PRIVMSG parse: tags (optional) prefix command #channel :text
function parseTwitchLine(line) {
  if (!line.includes('PRIVMSG')) return null;
  let tags = {};
  let rest = line;
  if (rest.startsWith('@')) {
    const sp = rest.indexOf(' ');
    for (const kv of rest.slice(1, sp).split(';')) {
      const eq = kv.indexOf('=');
      if (eq > 0) tags[kv.slice(0, eq)] = kv.slice(eq + 1);
    }
    rest = rest.slice(sp + 1);
  }
  const m = rest.match(/^:(\w+)![^ ]+ PRIVMSG #[^ ]+ :(.*)$/);
  if (!m) return null;
  return {
    id: tags.id || `${Date.now()}-${Math.random()}`,
    author: tags['display-name'] || m[1],
    text: m[2],
    color: tags.color || null,
  };
}

export default function useLiveChat({platform, watchUrl, enabled}) {
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | connecting | live | unavailable

  const push = useCallback(incoming => {
    if (!incoming.length) return;
    setMessages(prev => {
      const seen = new Set(prev.map(m => m.id));
      const fresh = incoming.filter(m => m && m.text && !seen.has(m.id));
      if (!fresh.length) return prev;
      return [...prev, ...fresh].slice(-MAX_MESSAGES);
    });
  }, []);

  // ── YouTube: resolve chat id (retrying until live), then poll ──
  useEffect(() => {
    if (!enabled || platform !== 'youtube') return undefined;
    const videoId = videoIdFromWatchUrl(watchUrl);
    if (!videoId) {
      setStatus('unavailable');
      return undefined;
    }
    let cancelled = false;
    let timer = null;
    let chatId = null;
    let pageToken = null;
    setStatus('connecting');

    const schedule = (fn, ms) => {
      if (!cancelled) timer = setTimeout(fn, ms);
    };

    const poll = async () => {
      try {
        const page = await fetchLiveChatMessages(chatId, pageToken);
        if (cancelled) return;
        pageToken = page.nextPageToken;
        push(page.messages);
        setStatus('live');
        schedule(poll, Math.max(page.pollingIntervalMillis, YT_MIN_POLL_MS));
      } catch {
        // Chat may have ended or the token hiccuped — back off and retry.
        schedule(poll, 15_000);
      }
    };

    const resolveChat = async () => {
      try {
        chatId = await getLiveChatId(videoId);
      } catch {
        chatId = null;
      }
      if (cancelled) return;
      if (chatId) poll();
      else schedule(resolveChat, YT_CHAT_ID_RETRY_MS); // not live yet
    };

    resolveChat();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [enabled, platform, watchUrl, push]);

  // ── Twitch: anonymous IRC over WebSocket ──
  useEffect(() => {
    if (!enabled || platform !== 'twitch') return undefined;
    let cancelled = false;
    let ws = null;
    let retryTimer = null;
    setStatus('connecting');

    const connect = async () => {
      const conn = await getConnection('twitch').catch(() => null);
      const login = conn?.user?.login;
      if (cancelled) return;
      if (!login) {
        setStatus('unavailable');
        return;
      }
      ws = new WebSocket(TWITCH_IRC_URL);
      ws.onopen = () => {
        ws.send('CAP REQ :twitch.tv/tags');
        ws.send(`NICK justinfan${Math.floor(10000 + Math.random() * 80000)}`);
        ws.send(`JOIN #${login.toLowerCase()}`);
        setStatus('live');
      };
      ws.onmessage = e => {
        const data = String(e.data || '');
        if (data.startsWith('PING')) {
          ws.send('PONG :tmi.twitch.tv');
          return;
        }
        const parsed = data.split('\r\n').map(parseTwitchLine).filter(Boolean);
        push(parsed);
      };
      ws.onclose = () => {
        if (!cancelled) {
          setStatus('connecting');
          retryTimer = setTimeout(connect, 5000);
        }
      };
      ws.onerror = () => {}; // onclose follows and handles the retry
    };

    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {}
      }
    };
  }, [enabled, platform, push]);

  useEffect(() => {
    if (!enabled) {
      setMessages([]);
      setStatus('idle');
    }
  }, [enabled]);

  return {messages, status};
}
