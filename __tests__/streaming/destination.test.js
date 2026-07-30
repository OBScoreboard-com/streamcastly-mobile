// Everything this module touches reaches native (Keychain) or the network
// (YouTube/Twitch APIs), so all three are mocked. What is under test is the
// decision logic: which destinations count as ready, and what each auth path
// resolves to.
jest.mock('../../src/utils/secureStorage', () => ({
  loadStreamKey: jest.fn(() => Promise.resolve(null)),
}));
jest.mock('../../src/features/streaming/connections', () => ({
  getConnection: jest.fn(() => Promise.resolve(null)),
}));
jest.mock('../../src/features/streaming/youtubeLive', () => ({
  createYouTubeBroadcast: jest.fn(),
}));
jest.mock('../../src/features/streaming/twitchLive', () => ({
  getTwitchStreamKey: jest.fn(),
  setTwitchChannel: jest.fn(() => Promise.resolve()),
  twitchIngestUrl: jest.fn(),
  watchUrlForTwitch: jest.fn(login => `https://twitch.tv/${login}`),
}));

const {loadStreamKey} = require('../../src/utils/secureStorage');
const {getConnection} = require('../../src/features/streaming/connections');
const {createYouTubeBroadcast} = require('../../src/features/streaming/youtubeLive');
const {
  getTwitchStreamKey,
  setTwitchChannel,
  twitchIngestUrl,
} = require('../../src/features/streaming/twitchLive');

const {
  AUTH,
  inspectPlatform,
  listReadyDestinations,
  resolveIngest,
} = require('../../src/features/streaming/destination');

beforeEach(() => {
  jest.clearAllMocks();
  loadStreamKey.mockResolvedValue(null);
  getConnection.mockResolvedValue(null);
});

describe('inspectPlatform', () => {
  it('finds a platform authorised by OAuth', async () => {
    getConnection.mockResolvedValue({
      accessToken: 'tok',
      user: {displayName: 'Padel Club', login: 'padelclub'},
    });
    const hit = await inspectPlatform('youtube');
    expect(hit.auth).toBe(AUTH.OAUTH);
    expect(hit.account.name).toBe('Padel Club');
  });

  it('finds a platform authorised by a saved stream key', async () => {
    // THE BUG THIS COVERS: the Go Live screen used to check only the OAuth
    // connection store, so a user who had pasted a YouTube stream key into the
    // setup form — the documented fallback, and the only path for anyone who
    // will not grant OAuth scopes — was told "No destination" while being
    // perfectly able to broadcast.
    loadStreamKey.mockResolvedValue('abcd-efgh');
    const hit = await inspectPlatform('youtube');
    expect(hit.auth).toBe(AUTH.KEY);
    expect(hit.platform.id).toBe('youtube');
  });

  it('prefers OAuth over a stale saved key on the same platform', async () => {
    getConnection.mockResolvedValue({accessToken: 'tok', user: null});
    loadStreamKey.mockResolvedValue('old-key');
    expect((await inspectPlatform('twitch')).auth).toBe(AUTH.OAUTH);
  });

  it('reports nothing when neither credential exists', async () => {
    expect(await inspectPlatform('youtube')).toBeNull();
  });

  it('never claims TikTok or custom RTMP are pre-configured', async () => {
    // Neither persists anything — the user pastes a session URL each time —
    // so offering them as "ready" would strand the operator at the countdown.
    loadStreamKey.mockResolvedValue('should-be-ignored');
    expect(await inspectPlatform('tiktok')).toBeNull();
    expect(await inspectPlatform('custom')).toBeNull();
  });

  it('returns null for an unknown platform id', async () => {
    expect(await inspectPlatform('myspace')).toBeNull();
  });
});

describe('listReadyDestinations', () => {
  it('is empty when nothing is connected', async () => {
    expect(await listReadyDestinations('youtube')).toEqual([]);
  });

  it('puts the preferred platform first', async () => {
    // Both YouTube and Twitch have a saved key.
    loadStreamKey.mockImplementation(id =>
      Promise.resolve(id === 'youtube' || id === 'twitch' ? 'key' : null),
    );
    const ready = await listReadyDestinations('twitch');
    expect(ready.map(d => d.platform.id)).toEqual(['twitch', 'youtube']);
  });

  it('falls back to platform order when the preference is not connected', async () => {
    loadStreamKey.mockImplementation(id =>
      Promise.resolve(id === 'youtube' || id === 'twitch' ? 'key' : null),
    );
    const ready = await listReadyDestinations('tiktok');
    expect(ready.map(d => d.platform.id)).toEqual(['youtube', 'twitch']);
  });
});

describe('resolveIngest', () => {
  it('creates a YouTube broadcast and returns its watch URL', async () => {
    createYouTubeBroadcast.mockResolvedValue({
      rtmpUrl: 'rtmp://a.rtmp.youtube.com/live2/xyz',
      watchUrl: 'https://youtube.com/watch?v=1',
    });
    const res = await resolveIngest({
      platformId: 'youtube',
      auth: AUTH.OAUTH,
      title: 'Padel — Stream Castly',
      height: 720,
      fps: 30,
    });
    expect(createYouTubeBroadcast).toHaveBeenCalledWith(
      expect.objectContaining({title: 'Padel — Stream Castly', height: 720, fps: 30}),
    );
    expect(res.rtmpUrl).toContain('rtmp://');
    expect(res.watchUrl).toBe('https://youtube.com/watch?v=1');
  });

  it('sets the Twitch title and resolves the regional ingest', async () => {
    getConnection.mockResolvedValue({accessToken: 't', user: {login: 'padelclub'}});
    getTwitchStreamKey.mockResolvedValue('live_123');
    twitchIngestUrl.mockResolvedValue('rtmp://fra.contribute.live-video.net/app/live_123');

    const res = await resolveIngest({
      platformId: 'twitch',
      auth: AUTH.OAUTH,
      title: 'Match',
    });
    expect(setTwitchChannel).toHaveBeenCalledWith({title: 'Match'});
    expect(res.rtmpUrl).toContain('contribute.live-video.net');
    expect(res.watchUrl).toBe('https://twitch.tv/padelclub');
  });

  it('builds the URL from a saved key on the non-OAuth path', async () => {
    loadStreamKey.mockResolvedValue('my-key');
    const res = await resolveIngest({platformId: 'youtube', auth: AUTH.KEY});
    expect(res.rtmpUrl).toBe('rtmp://a.rtmp.youtube.com/live2/my-key');
    expect(res.watchUrl).toBeNull();
  });

  it('throws a presentable message when the saved key has vanished', async () => {
    loadStreamKey.mockResolvedValue(null);
    await expect(
      resolveIngest({platformId: 'youtube', auth: AUTH.KEY}),
    ).rejects.toThrow(/stream key/i);
  });

  it('throws on an unknown destination rather than publishing nowhere', async () => {
    await expect(
      resolveIngest({platformId: 'myspace', auth: AUTH.KEY}),
    ).rejects.toThrow(/Unknown destination/);
  });
});
