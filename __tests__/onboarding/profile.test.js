import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ensureOnboardingStream,
  consumeFunnelHandoff,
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
  scoreboardId: 'broadcast-pro-violet',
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
        scoreboardId: 'broadcast-pro-violet',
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
      catalogId: 'broadcast-pro-violet',
      category: 'scoreboard',
      visible: true,
    });
    expect(tpl.scoringConfig).toEqual(expect.objectContaining({setsToWin: 2, goldenPoint: false}));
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

    expect(createTemplate).toHaveBeenCalledWith(
      expect.objectContaining({sport: 'padel', scoreboardId: 'broadcast-pro-teal'}),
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
