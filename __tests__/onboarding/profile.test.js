import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ensureOnboardingStream,
  consumeFunnelHandoff,
  resetFunnelRun,
  PROFILE_KEY,
} from '../../src/features/onboarding/profile';
import {createTemplate} from '../../src/features/templates/data';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/features/templates/data', () => ({
  createTemplate: jest.fn(),
}));

const USER = 'user-1';
const OTHER = 'user-2';

// A finished funnel run. `completed` is what makes a profile eligible — it is
// written by OnboardingScreen's finish(), never by the header "Log in" pill.
const finishedProfile = {
  completed: true,
  sport: 'tennis',
  teamA: 'Alcaraz',
  teamB: 'Sinner',
  scoreboardId: 'aqua-slate',
  boardPicked: true,
};

async function setProfile(profile) {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

async function readProfile() {
  return JSON.parse(await AsyncStorage.getItem(PROFILE_KEY));
}

let nextId = 0;

beforeEach(async () => {
  await AsyncStorage.clear();
  nextId = 0;
  createTemplate.mockReset();
  createTemplate.mockImplementation(async tpl => ({id: `tpl-${++nextId}`, ...tpl}));
});

describe('ensureOnboardingStream', () => {
  test('returns null when no profile was saved', async () => {
    expect(await ensureOnboardingStream(USER)).toBeNull();
    expect(createTemplate).not.toHaveBeenCalled();
  });

  test('returns null without a user id — there is nobody to own the row', async () => {
    await setProfile(finishedProfile);
    expect(await ensureOnboardingStream(null)).toBeNull();
    expect(createTemplate).not.toHaveBeenCalled();
  });

  test('returns null when the user bailed to Login without finishing the funnel', async () => {
    await setProfile({...finishedProfile, completed: false});
    expect(await ensureOnboardingStream(USER)).toBeNull();
    expect(createTemplate).not.toHaveBeenCalled();
  });

  test('creates the configured stream and records it in the per-user ledger', async () => {
    await setProfile(finishedProfile);

    const res = await ensureOnboardingStream(USER);

    expect(createTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Alcaraz vs Sinner',
        sport: 'tennis',
        teamA: 'Alcaraz',
        teamB: 'Sinner',
        scoreboardId: 'aqua-slate',
        streamType: 'sports',
      }),
    );
    expect(res).toMatchObject({created: true});
    expect(res.template).toMatchObject({id: 'tpl-1', name: 'Alcaraz vs Sinner'});

    const stored = await readProfile();
    expect(stored.streams[USER]).toBe('tpl-1');
  });

  test('carries a real overlay stack and scoring config, not just the legacy columns', async () => {
    await setProfile(finishedProfile);

    await ensureOnboardingStream(USER);

    const [tpl] = createTemplate.mock.calls[0];
    expect(tpl.overlays).toHaveLength(1);
    expect(tpl.overlays[0]).toMatchObject({
      catalogId: 'aqua-slate',
      category: 'scoreboard',
      visible: true,
    });
    expect(tpl.scoringConfig).toEqual(expect.objectContaining({setsToWin: 2, goldenPoint: false}));
  });

  test('the studio-built overlay stack and scoring config pass through verbatim, with legacy mirrors', async () => {
    const stack = [
      {instanceId: 'b-1', catalogId: 'red-classic', category: 'scoreboard', position: 'bottom-left', theme: null, visible: true, fields: {}},
      {instanceId: 'l-1', catalogId: 'counter-livein', category: 'title', position: 'top-right', theme: 'dark', visible: true, fields: {text: 'LIVE'}},
    ];
    await setProfile({
      ...finishedProfile,
      overlays: stack,
      scoringConfig: {goldenPoint: true, setsToWin: 3, tiebreak: false, initialServer: 'B'},
      colorA: '#E11D48',
      colorB: '#2563EB',
    });

    await ensureOnboardingStream(USER);

    const [tpl] = createTemplate.mock.calls[0];
    expect(tpl.overlays).toEqual(stack);
    expect(tpl.scoringConfig).toEqual({
      goldenPoint: true,
      setsToWin: 3,
      tiebreak: false,
      initialServer: 'B',
    });
    // Legacy columns mirror the edited config + the stack's board layer.
    expect(tpl.goldenPoint).toBe(true);
    expect(tpl.setsToWin).toBe(3);
    expect(tpl.scoreboardId).toBe('red-classic');
    expect(tpl.teamAColor).toBe('#E11D48');
    expect(tpl.teamBColor).toBe('#2563EB');
  });

  test('rally sports without a scoring step get rally defaults and NO tennis keys', async () => {
    await setProfile({completed: true, sport: 'badminton', teamA: '', teamB: ''});

    await ensureOnboardingStream(USER);

    const [tpl] = createTemplate.mock.calls[0];
    expect(tpl.scoringConfig).toMatchObject({pointsToWin: 21, winBy: 2, gamesToWin: 2});
    expect(tpl.scoringConfig).not.toHaveProperty('goldenPoint');
    expect(tpl.scoringConfig).not.toHaveProperty('setsToWin');
    // The legacy columns keep their neutral defaults for the old live path.
    expect(tpl.goldenPoint).toBe(false);
    expect(tpl.setsToWin).toBe(2);
  });

  test('an empty persisted stack falls back to synthesising the picked board', async () => {
    await setProfile({...finishedProfile, overlays: []});

    await ensureOnboardingStream(USER);

    const [tpl] = createTemplate.mock.calls[0];
    expect(tpl.overlays).toHaveLength(1);
    expect(tpl.overlays[0]).toMatchObject({
      category: 'scoreboard',
      catalogId: 'aqua-slate',
    });
  });

  test('name, description, platform and quality choices flow into the template', async () => {
    await setProfile({
      ...finishedProfile,
      streamName: '  Club Finals  ',
      streamDescription: 'Live from Court 1',
      streamPlatform: 'youtube',
      orientation: 'portrait',
      resolution: '1080p',
      fps: 60,
      bitrate: 4000000,
    });

    await ensureOnboardingStream(USER);

    const [tpl] = createTemplate.mock.calls[0];
    expect(tpl.name).toBe('Club Finals');
    expect(tpl.description).toBe('Live from Court 1');
    expect(tpl.streamPlatform).toBe('youtube');
    // Portrait 1080p → transposed dimensions.
    expect(tpl.videoWidth).toBe(1080);
    expect(tpl.videoHeight).toBe(1920);
    expect(tpl.videoFps).toBe(60);
    expect(tpl.videoBitrate).toBe(4000000);
  });

  test('quality defaults to landscape 720p/30/2.5Mbps when the funnel never set it', async () => {
    await setProfile(finishedProfile);

    await ensureOnboardingStream(USER);

    const [tpl] = createTemplate.mock.calls[0];
    expect(tpl.videoWidth).toBe(1280);
    expect(tpl.videoHeight).toBe(720);
    expect(tpl.videoFps).toBe(30);
    expect(tpl.videoBitrate).toBe(2500000);
    expect(tpl.streamPlatform).toBeNull();
    expect(tpl.name).toBe('Alcaraz vs Sinner');
  });

  test('a common-stream funnel seeds a common template: no board synth, empty scoring', async () => {
    const stack = [
      {instanceId: 'l-1', catalogId: 'counter-livein', category: 'title', position: 'top-right', theme: null, visible: true, fields: {}},
    ];
    await setProfile({
      completed: true,
      streamType: 'common',
      streamName: 'Club announcements',
      overlays: stack,
    });

    await ensureOnboardingStream(USER);

    const [tpl] = createTemplate.mock.calls[0];
    expect(tpl.streamType).toBe('common');
    expect(tpl.name).toBe('Club announcements');
    expect(tpl.overlays).toEqual(stack);
    expect(tpl.scoringConfig).toEqual({});
  });

  test('a common stream with an EMPTY stack stays a clean feed (no scoreboard back-fill)', async () => {
    await setProfile({completed: true, streamType: 'common', overlays: []});

    await ensureOnboardingStream(USER);

    const [tpl] = createTemplate.mock.calls[0];
    expect(tpl.streamType).toBe('common');
    expect(tpl.overlays).toEqual([]);
    expect(tpl.name).toBe('My first live stream');
  });

  test('a finished funnel with no answers still yields the default padel stream', async () => {
    // "Skip questions" → straight to the board step → Continue without picking.
    await setProfile({completed: true, sport: null, teamA: '', teamB: '', boardPicked: false});

    const res = await ensureOnboardingStream(USER);

    expect(res.created).toBe(true);
    expect(createTemplate).toHaveBeenCalledWith(
      expect.objectContaining({name: 'My first Padel stream', sport: 'padel'}),
    );
  });

  test('legacy profiles (overlay colourway, no scoreboardId) still map to a real board', async () => {
    await setProfile({completed: true, overlay: 'aqua', overlayPicked: true, sport: null});

    await ensureOnboardingStream(USER);

    // 'aqua' maps to Aqua Slate — the legacy colourway keys are the web's own
    // board names, so each now resolves to its namesake web board.
    expect(createTemplate).toHaveBeenCalledWith(
      expect.objectContaining({sport: 'padel', scoreboardId: 'aqua-slate'}),
    );
  });

  // The defect this whole change exists for: seeding used to be gated on the
  // account having zero streams, so existing accounts lost the funnel entirely.
  test('creates the stream for an account that already has streams', async () => {
    await setProfile(finishedProfile);

    const res = await ensureOnboardingStream(USER);

    expect(res.created).toBe(true);
    expect(createTemplate).toHaveBeenCalledTimes(1);
  });

  test('never creates twice for the same user', async () => {
    await setProfile(finishedProfile);
    const first = await ensureOnboardingStream(USER);
    createTemplate.mockClear();

    const second = await ensureOnboardingStream(USER);

    expect(createTemplate).not.toHaveBeenCalled();
    expect(second).toMatchObject({created: false});
    expect(second.template.id).toBe(first.template.id);
  });

  test('concurrent calls for the same user create exactly one stream', async () => {
    await setProfile(finishedProfile);

    const [a, b] = await Promise.all([
      ensureOnboardingStream(USER),
      ensureOnboardingStream(USER),
    ]);

    expect(createTemplate).toHaveBeenCalledTimes(1);
    expect(a.template.id).toBe(b.template.id);
  });

  test('a different account signing in gets its own stream', async () => {
    await setProfile(finishedProfile);
    await ensureOnboardingStream(USER);

    const res = await ensureOnboardingStream(OTHER);

    expect(createTemplate).toHaveBeenCalledTimes(2);
    expect(res.created).toBe(true);

    const stored = await readProfile();
    expect(stored.streams[USER]).toBe('tpl-1');
    expect(stored.streams[OTHER]).toBe('tpl-2');
  });

  test('a create failure leaves the ledger untouched so the next entry point retries', async () => {
    await setProfile(finishedProfile);
    createTemplate.mockRejectedValueOnce(new Error('network down'));

    expect(await ensureOnboardingStream(USER)).toBeNull();
    expect((await readProfile()).streams).toBeUndefined();

    // Next app launch / screen focus retries and succeeds.
    const res = await ensureOnboardingStream(USER);
    expect(res).toMatchObject({created: true});
    expect(res.template.id).toBe('tpl-1');
  });
});

describe('consumeFunnelHandoff', () => {
  test('fires once for an account created during the funnel', async () => {
    await setProfile({...finishedProfile, signedUpInFunnel: true});

    expect(await consumeFunnelHandoff()).toBe(true);
    expect(await consumeFunnelHandoff()).toBe(false);
  });

  test('records the one-shot flag so later launches stay on Home', async () => {
    await setProfile({...finishedProfile, signedUpInFunnel: true});
    await consumeFunnelHandoff();

    expect(await readProfile()).toMatchObject({funnelHandoffDone: true});
  });

  test('does not fire when the account was not created during the funnel', async () => {
    // Returning user who tapped the header "Log in" pill — they built nothing
    // here, so nothing gets pushed over their Home.
    await setProfile({...finishedProfile, signedUpInFunnel: false});
    expect(await consumeFunnelHandoff()).toBe(false);
  });

  test('does not fire with no stored profile at all', async () => {
    expect(await consumeFunnelHandoff()).toBe(false);
  });
});

// Login → "Create one" runs the funnel again against the same stored profile.
describe('resetFunnelRun', () => {
  test('clears the previous run\'s verdict so an abandoned re-run seeds nothing', async () => {
    await setProfile({...finishedProfile, signedUpInFunnel: true});
    await consumeFunnelHandoff();

    await resetFunnelRun();

    expect(await readProfile()).toMatchObject({
      completed: false,
      signedUpInFunnel: false,
      funnelHandoffDone: false,
    });
    // The half-finished re-run must not become a stream on the next sign-in.
    expect(await ensureOnboardingStream(USER)).toBeNull();
    expect(createTemplate).not.toHaveBeenCalled();
  });

  test('lets the account created by the new run be walked into its stream', async () => {
    await setProfile({...finishedProfile, signedUpInFunnel: true});
    await consumeFunnelHandoff();
    expect(await consumeFunnelHandoff()).toBe(false);

    await resetFunnelRun();
    // The new run reaches its signup step and finishes.
    const p = await readProfile();
    await setProfile({...p, completed: true, signedUpInFunnel: true});

    expect(await consumeFunnelHandoff()).toBe(true);
  });

  test('keeps the per-user ledger — those streams were already delivered', async () => {
    await setProfile(finishedProfile);
    await ensureOnboardingStream(USER);

    await resetFunnelRun();

    expect((await readProfile()).streams).toEqual({[USER]: 'tpl-1'});
  });

  test('is a no-op with no stored profile', async () => {
    await resetFunnelRun();
    expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
  });
});
