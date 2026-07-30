// StreamingBridge builds a NativeEventEmitter at module scope, so it can never
// be imported under Jest — mock it before requiring anything that pulls it in.
jest.mock('../../src/features/streaming/StreamingBridge', () => ({
  getDeviceStatus: jest.fn(() => Promise.resolve(null)),
}));

const {
  SEVERITY,
  worst,
  checkAudio,
  checkBattery,
  checkThermal,
  checkNetwork,
  cachedProbe,
  invalidateProbe,
} = require('../../src/features/streaming/preflight');

describe('worst', () => {
  it('lets a single bad reading colour the whole strip', () => {
    expect(worst([SEVERITY.OK, SEVERITY.OK, SEVERITY.BAD])).toBe(SEVERITY.BAD);
  });

  it('ranks warn above unknown, and unknown above ok', () => {
    expect(worst([SEVERITY.OK, SEVERITY.UNKNOWN])).toBe(SEVERITY.UNKNOWN);
    expect(worst([SEVERITY.UNKNOWN, SEVERITY.WARN])).toBe(SEVERITY.WARN);
    expect(worst([SEVERITY.WARN, SEVERITY.BAD])).toBe(SEVERITY.BAD);
  });

  it('is ok when there is nothing to report', () => {
    expect(worst([])).toBe(SEVERITY.OK);
  });
});

describe('checkAudio', () => {
  it('fails hard when the microphone permission is missing', () => {
    const r = checkAudio(null, false, false);
    expect(r.severity).toBe(SEVERITY.BAD);
    expect(r.value).toBe('No access');
  });

  it('reports "Ready" rather than "Silent" when no level exists yet', () => {
    // The mic is attached at startStream, not during preview, so there is no
    // level to read on the Go Live screen. Grading that silence as a dead mic
    // would put a permanent red dot on a working setup.
    const r = checkAudio(null, false, true);
    expect(r.severity).toBe(SEVERITY.OK);
    expect(r.value).toBe('Ready');
  });

  it('warns when muted, without claiming the mic is broken', () => {
    const r = checkAudio(0.4, true, true);
    expect(r.severity).toBe(SEVERITY.WARN);
    expect(r.value).toBe('Muted');
  });

  it('flags a genuinely silent input once levels are flowing', () => {
    expect(checkAudio(0.001, false, true).severity).toBe(SEVERITY.BAD);
  });

  it('flags clipping', () => {
    expect(checkAudio(0.99, false, true).severity).toBe(SEVERITY.WARN);
  });

  it('passes a healthy level', () => {
    expect(checkAudio(0.35, false, true).severity).toBe(SEVERITY.OK);
  });
});

describe('checkBattery', () => {
  it('is unknown when the platform gives no reading', () => {
    expect(checkBattery(null, false).severity).toBe(SEVERITY.UNKNOWN);
  });

  it('is always ok while charging, even at a low percentage', () => {
    const r = checkBattery(0.05, true);
    expect(r.severity).toBe(SEVERITY.OK);
    expect(r.value).toBe('5% charging');
  });

  it('escalates as the charge drops', () => {
    expect(checkBattery(0.8, false).severity).toBe(SEVERITY.OK);
    expect(checkBattery(0.35, false).severity).toBe(SEVERITY.WARN);
    expect(checkBattery(0.1, false).severity).toBe(SEVERITY.BAD);
  });
});

describe('checkThermal', () => {
  it('treats a missing reading as nominal rather than alarming', () => {
    expect(checkThermal(undefined).severity).toBe(SEVERITY.OK);
    expect(checkThermal('nominal').severity).toBe(SEVERITY.OK);
    expect(checkThermal('fair').severity).toBe(SEVERITY.OK);
  });

  it('warns when the phone is already hot before encoding starts', () => {
    expect(checkThermal('serious').severity).toBe(SEVERITY.WARN);
    expect(checkThermal('critical').severity).toBe(SEVERITY.BAD);
  });
});

describe('checkNetwork', () => {
  const realFetch = global.fetch;
  let nowSpy;

  afterEach(() => {
    global.fetch = realFetch;
    nowSpy?.mockRestore();
    nowSpy = null;
    invalidateProbe();
  });

  // measureUploadBps divides by wall time and returns null when that is zero,
  // which a synchronous fetch mock always is. Advance a fake clock so the probe
  // sees a plausible transfer instead of an instantaneous one.
  const mockUpload = ({msPerCall = 125} = {}) => {
    let t = 1_000_000;
    nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => {
      t += msPerCall;
      return t;
    });
    global.fetch = jest.fn(() =>
      Promise.resolve({ok: true, text: () => Promise.resolve('')}),
    );
  };

  it('passes a connection with comfortable headroom', async () => {
    // 1 MB in ~125 ms => ~64 Mbps, far above a 2.5 Mbps target.
    mockUpload({msPerCall: 125});
    const r = await checkNetwork(2_500_000, {force: true});
    expect(r.severity).toBe(SEVERITY.OK);
    expect(r.id).toBe('network');
    expect(r.measured).toBeGreaterThan(2_500_000);
  });

  it('fails a connection that cannot carry the target bitrate', async () => {
    // 1 MB in 8 s => ~1 Mbps, below a 2.5 Mbps target.
    mockUpload({msPerCall: 8000});
    const r = await checkNetwork(2_500_000, {force: true});
    expect(r.severity).toBe(SEVERITY.BAD);
    expect(r.detail).toMatch(/lower bitrate/i);
  });

  it('warns on a borderline connection', async () => {
    // 1 MB in ~2.7 s => ~3 Mbps against a 2.5 Mbps target: over 1x, under 1.5x.
    mockUpload({msPerCall: 2700});
    const r = await checkNetwork(2_500_000, {force: true});
    expect(r.severity).toBe(SEVERITY.WARN);
  });

  it('reports unknown when the probe cannot complete', async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const r = await checkNetwork(2_500_000, {force: true});
    expect(r.severity).toBe(SEVERITY.UNKNOWN);
    expect(r.measured).toBeNull();
  });

  it('caches the reading so tab focus does not re-upload a megabyte', async () => {
    mockUpload();
    await checkNetwork(2_500_000, {force: true});
    const callsAfterFirst = global.fetch.mock.calls.length;
    expect(cachedProbe()).not.toBeNull();

    await checkNetwork(2_500_000);
    expect(global.fetch.mock.calls.length).toBe(callsAfterFirst);
  });

  it('re-probes when the user explicitly asks', async () => {
    mockUpload();
    await checkNetwork(2_500_000, {force: true});
    const before = global.fetch.mock.calls.length;
    await checkNetwork(2_500_000, {force: true});
    expect(global.fetch.mock.calls.length).toBeGreaterThan(before);
  });

  it('forgets the cached reading when invalidated', async () => {
    mockUpload();
    await checkNetwork(2_500_000, {force: true});
    invalidateProbe();
    expect(cachedProbe()).toBeNull();
  });
});
