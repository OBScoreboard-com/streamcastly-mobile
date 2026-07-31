/**
 * createYouTubeBroadcast — the go-live ingest contract.
 *
 * The regression under test: metadata (title/description/privacy) is written
 * to the broadcast we insert, so the video that GOES LIVE must be that same
 * broadcast. That is only guaranteed when every broadcast gets its OWN ingest
 * stream — a shared/reusable stream key can resume an older still-live
 * broadcast (or start a stale upcoming one bound to the same key), and the
 * operator sees "my metadata isn't reflecting".
 */
jest.mock('react-native-app-auth', () => ({authorize: jest.fn()}));
jest.mock('../../src/features/streaming/connections', () => ({
  getConnection: jest.fn(),
  saveConnection: jest.fn().mockResolvedValue(undefined),
  clearConnection: jest.fn(),
}));

import {createYouTubeBroadcast} from '../../src/features/streaming/youtubeLive';
import {getConnection} from '../../src/features/streaming/connections';

const FRESH_INGEST = {
  ingestionAddress: 'rtmp://a.rtmp.youtube.com/live2',
  streamName: 'FRESH-KEY',
};

function jsonResponse(body) {
  return Promise.resolve({ok: true, json: () => Promise.resolve(body)});
}

describe('createYouTubeBroadcast', () => {
  let calls;

  beforeEach(() => {
    calls = [];
    getConnection.mockResolvedValue({
      accessToken: 'tok',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
      // A cached reusable stream from an older build — must NOT be used.
      ytStream: {
        id: 'cached-stream',
        rtmpUrl: 'rtmp://a.rtmp.youtube.com/live2/CACHED-KEY',
      },
    });
    global.fetch = jest.fn((url, opts = {}) => {
      calls.push({url, opts});
      if (url.includes('/liveStreams')) {
        return jsonResponse({
          id: 'fresh-stream',
          cdn: {ingestionInfo: FRESH_INGEST},
        });
      }
      if (url.includes('/liveBroadcasts/bind')) {
        return jsonResponse({id: 'new-broadcast'});
      }
      if (url.includes('/liveBroadcasts')) {
        return jsonResponse({id: 'new-broadcast'});
      }
      return jsonResponse({});
    });
  });

  it('gives every broadcast its own fresh ingest stream (never a cached key)', async () => {
    const res = await createYouTubeBroadcast({
      title: 'Finals',
      description: 'Court 1',
      privacy: 'unlisted',
    });

    // The returned ingest must belong to the freshly inserted stream, so the
    // encoder feed can only ever start THIS broadcast.
    expect(res.rtmpUrl).toBe('rtmp://a.rtmp.youtube.com/live2/FRESH-KEY');
    expect(res.streamId).toBe('fresh-stream');
    expect(res.broadcastId).toBe('new-broadcast');

    const streamInsert = calls.find(
      c => c.url.includes('/liveStreams') && c.opts.method === 'POST',
    );
    expect(streamInsert).toBeTruthy();
    // Single-use by design: a reusable stream is exactly what caused stale
    // broadcasts to hijack the feed.
    const body = JSON.parse(streamInsert.opts.body);
    expect(body.contentDetails?.isReusable).not.toBe(true);

    // And it must be bound to the new broadcast.
    const bindCall = calls.find(c => c.url.includes('/liveBroadcasts/bind'));
    expect(bindCall.url).toContain('id=new-broadcast');
    expect(bindCall.url).toContain('streamId=fresh-stream');
  });

  it('applies edited metadata to a selected scheduled broadcast', async () => {
    // The GET that reads the broadcast's current state before the merge-update.
    global.fetch = jest.fn((url, opts = {}) => {
      calls.push({url, opts});
      if (url.includes('/liveStreams')) {
        return jsonResponse({id: 'fresh-stream', cdn: {ingestionInfo: FRESH_INGEST}});
      }
      if (url.includes('/liveBroadcasts/bind')) {
        return jsonResponse({});
      }
      if (url.includes('/liveBroadcasts') && (!opts.method || opts.method === 'GET')) {
        return jsonResponse({
          items: [
            {
              id: 'sched-1',
              snippet: {
                title: 'Old Studio title',
                description: 'Old Studio description',
                scheduledStartTime: '2026-08-02T10:00:00Z',
              },
              status: {privacyStatus: 'public', selfDeclaredMadeForKids: true},
            },
          ],
        });
      }
      return jsonResponse({});
    });

    await createYouTubeBroadcast({
      title: 'Edited title',
      description: 'Edited description',
      privacy: 'unlisted',
      existingBroadcastId: 'sched-1',
    });

    const metaUpdate = calls.find(
      c =>
        c.url.includes('/liveBroadcasts') &&
        c.opts.method === 'PUT' &&
        c.url.includes('snippet'),
    );
    expect(metaUpdate).toBeTruthy();
    const body = JSON.parse(metaUpdate.opts.body);
    expect(body.id).toBe('sched-1');
    expect(body.snippet.title).toBe('Edited title');
    expect(body.snippet.description).toBe('Edited description');
    expect(body.status.privacyStatus).toBe('unlisted');
    // snippet updates REPLACE the part — the original scheduled time and the
    // made-for-kids declaration must be carried over, not wiped.
    expect(body.snippet.scheduledStartTime).toBe('2026-08-02T10:00:00Z');
    expect(body.status.selfDeclaredMadeForKids).toBe(true);
  });

  it('writes title, description and privacy onto the broadcast insert', async () => {
    await createYouTubeBroadcast({
      title: 'Semifinal — Club Cup',
      description: 'Live from Court 2',
      privacy: 'private',
    });

    const broadcastInsert = calls.find(
      c =>
        c.url.includes('/liveBroadcasts') &&
        !c.url.includes('/bind') &&
        c.opts.method === 'POST',
    );
    expect(broadcastInsert).toBeTruthy();
    const body = JSON.parse(broadcastInsert.opts.body);
    expect(body.snippet.title).toBe('Semifinal — Club Cup');
    expect(body.snippet.description).toBe('Live from Court 2');
    expect(body.status.privacyStatus).toBe('private');
    expect(body.contentDetails.enableAutoStart).toBe(true);
    expect(body.contentDetails.enableAutoStop).toBe(true);
  });
});
