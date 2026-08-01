// The custom RTMP store keeps two Keychain slots in sync: the ASSEMBLED URL
// under 'custom' (what destination.resolveIngest publishes to) and the raw
// parts under 'custom-config' (what editors re-open). The Keychain itself is
// native, so secureStorage is replaced with an in-memory map.
jest.mock('../../src/utils/secureStorage', () => {
  const store = new Map();
  return {
    __store: store,
    saveStreamKey: jest.fn((platform, key) => {
      store.set(platform, key);
      return Promise.resolve();
    }),
    loadStreamKey: jest.fn(platform => Promise.resolve(store.get(platform) || '')),
    deleteStreamKey: jest.fn(platform => {
      store.delete(platform);
      return Promise.resolve();
    }),
  };
});

const storage = require('../../src/utils/secureStorage');
const {
  assembleCustomUrl,
  saveCustomRtmp,
  loadCustomRtmp,
  clearCustomRtmp,
} = require('../../src/features/streaming/customRtmp');

beforeEach(() => {
  storage.__store.clear();
  jest.clearAllMocks();
});

describe('assembleCustomUrl', () => {
  it('returns the bare URL when there is nothing to add', () => {
    expect(assembleCustomUrl('rtmp://host/live')).toBe('rtmp://host/live');
  });

  it('appends the key as a path segment, deduping trailing slashes', () => {
    expect(assembleCustomUrl('rtmp://host/live/', 'k1')).toBe('rtmp://host/live/k1');
  });

  it('injects encoded inline auth after the scheme', () => {
    expect(assembleCustomUrl('rtmps://host/live', 'k', 'u ser', 'p@ss')).toBe(
      'rtmps://u%20ser:p%40ss@host/live/k',
    );
  });

  it('ignores auth unless both username and password are set', () => {
    expect(assembleCustomUrl('rtmp://host/live', '', 'user', '')).toBe('rtmp://host/live');
  });

  it('returns empty for an empty URL', () => {
    expect(assembleCustomUrl('', 'key', 'u', 'p')).toBe('');
  });
});

describe('save / load / clear round-trip', () => {
  it('persists the assembled URL under custom and the parts under custom-config', async () => {
    await saveCustomRtmp({url: 'rtmp://host/live', key: 'k1', name: 'Club server'});
    expect(storage.__store.get('custom')).toBe('rtmp://host/live/k1');
    expect(await loadCustomRtmp()).toEqual({
      url: 'rtmp://host/live',
      key: 'k1',
      name: 'Club server',
      user: '',
      pass: '',
    });
  });

  it('clears both slots when saved with an empty URL', async () => {
    await saveCustomRtmp({url: 'rtmp://host/live', key: 'k1'});
    await saveCustomRtmp({url: '  ', key: 'k1'});
    expect(storage.__store.has('custom')).toBe(false);
    expect(await loadCustomRtmp()).toBeNull();
  });

  it('clearCustomRtmp removes both slots', async () => {
    await saveCustomRtmp({url: 'rtmp://host/live'});
    await clearCustomRtmp();
    expect(storage.__store.has('custom')).toBe(false);
    expect(storage.__store.has('custom-config')).toBe(false);
  });

  it('returns null for corrupt stored parts', async () => {
    storage.__store.set('custom-config', 'not-json');
    expect(await loadCustomRtmp()).toBeNull();
  });
});
