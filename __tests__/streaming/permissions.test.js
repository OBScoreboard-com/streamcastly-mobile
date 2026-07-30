// The hang this file guards against: entering the live screen rotates the
// Android activity (Stream is landscape-locked, everything else portrait), and
// a permission request issued across that recreation has its result delivered
// to the destroyed activity — so the JS promise never settles at all. Awaiting
// it parked the Go Live -> Stream transition on "Starting camera…" forever.

jest.mock('react-native', () => ({
  Platform: {OS: 'android'},
  PermissionsAndroid: {
    PERMISSIONS: {CAMERA: 'android.permission.CAMERA', RECORD_AUDIO: 'android.permission.RECORD_AUDIO'},
    RESULTS: {GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again'},
    check: jest.fn(),
    requestMultiple: jest.fn(),
  },
  Linking: {openSettings: jest.fn()},
}));
jest.mock('../../src/components/ui', () => ({dialog: {alert: jest.fn()}}));

const {PermissionsAndroid} = require('react-native');
const {
  ensureStreamPermissions,
  checkStreamPermissions,
} = require('../../src/features/streaming/permissions');

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe('checkStreamPermissions', () => {
  it('is true only when both camera and mic are held', async () => {
    PermissionsAndroid.check.mockResolvedValue(true);
    expect(await checkStreamPermissions()).toBe(true);

    PermissionsAndroid.check.mockImplementation(p =>
      Promise.resolve(p === 'android.permission.CAMERA'),
    );
    expect(await checkStreamPermissions()).toBe(false);
  });

  it('never shows a dialog', async () => {
    PermissionsAndroid.check.mockResolvedValue(true);
    await checkStreamPermissions();
    expect(PermissionsAndroid.requestMultiple).not.toHaveBeenCalled();
  });
});

describe('ensureStreamPermissions', () => {
  it('does not request when both permissions are already granted', async () => {
    // This is the fix: the old version called requestMultiple unconditionally,
    // which is what could hang across the rotation into the live screen.
    PermissionsAndroid.check.mockResolvedValue(true);

    const res = await ensureStreamPermissions();

    expect(res).toEqual({granted: true, neverAskAgain: false});
    expect(PermissionsAndroid.requestMultiple).not.toHaveBeenCalled();
  });

  it('requests when a permission is genuinely missing', async () => {
    PermissionsAndroid.check.mockResolvedValue(false);
    PermissionsAndroid.requestMultiple.mockResolvedValue({
      'android.permission.CAMERA': 'granted',
      'android.permission.RECORD_AUDIO': 'granted',
    });

    expect(await ensureStreamPermissions()).toEqual({granted: true, neverAskAgain: false});
    expect(PermissionsAndroid.requestMultiple).toHaveBeenCalled();
  });

  it('reports neverAskAgain so the caller can deep-link to Settings', async () => {
    PermissionsAndroid.check.mockResolvedValue(false);
    PermissionsAndroid.requestMultiple.mockResolvedValue({
      'android.permission.CAMERA': 'never_ask_again',
      'android.permission.RECORD_AUDIO': 'granted',
    });

    const res = await ensureStreamPermissions();
    expect(res.granted).toBe(false);
    expect(res.neverAskAgain).toBe(true);
  });

  it('resolves rather than hanging when the request never settles', async () => {
    jest.useFakeTimers();
    // First check says "missing" so we take the request path; the re-read
    // after the timeout says the permission is in fact held.
    PermissionsAndroid.check.mockResolvedValueOnce(false).mockResolvedValue(true);
    // A promise that never resolves — exactly the rotation failure mode.
    PermissionsAndroid.requestMultiple.mockReturnValue(new Promise(() => {}));

    const pending = ensureStreamPermissions();
    // advanceTimersByTimeAsync flushes the microtask queue as it goes, so the
    // awaits inside ensureStreamPermissions actually progress.
    await jest.advanceTimersByTimeAsync(13_000);

    // The assertion that matters is that this resolves at all.
    await expect(pending).resolves.toEqual(
      expect.objectContaining({granted: expect.any(Boolean)}),
    );
  });

  it('re-reads the real permission state after a timeout', async () => {
    jest.useFakeTimers();
    PermissionsAndroid.check.mockResolvedValueOnce(false).mockResolvedValue(true);
    PermissionsAndroid.requestMultiple.mockReturnValue(new Promise(() => {}));

    const pending = ensureStreamPermissions();
    await jest.advanceTimersByTimeAsync(13_000);
    const res = await pending;

    // The user may have granted it in a dialog whose result we never received;
    // trusting the stale "denied" would lock them out of their own camera.
    expect(res.granted).toBe(true);
  });

  it('reports denied when the timeout re-read confirms it', async () => {
    jest.useFakeTimers();
    PermissionsAndroid.check.mockResolvedValue(false);
    PermissionsAndroid.requestMultiple.mockReturnValue(new Promise(() => {}));

    const pending = ensureStreamPermissions();
    await jest.advanceTimersByTimeAsync(13_000);

    expect((await pending).granted).toBe(false);
  });
});

describe('on iOS', () => {
  it('is a no-op — AVCaptureSession prompts on its own', async () => {
    jest.resetModules();
    jest.doMock('react-native', () => ({
      Platform: {OS: 'ios'},
      PermissionsAndroid: {PERMISSIONS: {}, RESULTS: {}, check: jest.fn(), requestMultiple: jest.fn()},
      Linking: {openSettings: jest.fn()},
    }));
    const perms = require('../../src/features/streaming/permissions');
    expect(await perms.ensureStreamPermissions()).toEqual({granted: true, neverAskAgain: false});
    expect(await perms.checkStreamPermissions()).toBe(true);
  });
});
