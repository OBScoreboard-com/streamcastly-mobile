import AsyncStorage from '@react-native-async-storage/async-storage';
import {maybeSeedFirstTemplate, PROFILE_KEY} from '../../src/features/onboarding/profile';
import {createTemplate} from '../../src/features/templates/data';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/features/templates/data', () => ({
  createTemplate: jest.fn(),
}));

const personalizedProfile = {
  sport: 'tennis',
  teamA: 'Alcaraz',
  teamB: 'Sinner',
  scoreboardId: 'broadcast-pro-violet',
  boardPicked: true,
};

async function setProfile(profile) {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

beforeEach(async () => {
  await AsyncStorage.clear();
  createTemplate.mockReset();
  createTemplate.mockImplementation(async tpl => ({id: 'tpl-1', ...tpl}));
});

test('returns null when no profile was saved', async () => {
  expect(await maybeSeedFirstTemplate()).toBeNull();
  expect(createTemplate).not.toHaveBeenCalled();
});

test('returns null when the profile has no personalization', async () => {
  await setProfile({sport: null, teamA: '', teamB: '', boardPicked: false, scoreboardId: null});
  expect(await maybeSeedFirstTemplate()).toBeNull();
  expect(createTemplate).not.toHaveBeenCalled();
});

test('seeds a template from a personalized profile and marks it consumed', async () => {
  await setProfile(personalizedProfile);

  const tpl = await maybeSeedFirstTemplate();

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
  expect(tpl).toMatchObject({id: 'tpl-1', name: 'Alcaraz vs Sinner'});

  const stored = JSON.parse(await AsyncStorage.getItem(PROFILE_KEY));
  expect(stored.seeded).toBe(true);
});

test('legacy profiles (overlay colourway, no scoreboardId) still map to a real board', async () => {
  await setProfile({overlay: 'aqua', overlayPicked: true, teamA: '', teamB: '', sport: null});

  await maybeSeedFirstTemplate();

  expect(createTemplate).toHaveBeenCalledWith(
    expect.objectContaining({
      name: 'My first Padel stream',
      sport: 'padel',
      scoreboardId: 'broadcast-pro-teal',
    }),
  );
});

test('runs only once — the seeded flag blocks later calls', async () => {
  await setProfile(personalizedProfile);
  await maybeSeedFirstTemplate();
  createTemplate.mockClear();

  expect(await maybeSeedFirstTemplate()).toBeNull();
  expect(createTemplate).not.toHaveBeenCalled();
});

test('a create failure returns null and leaves the profile unconsumed for retry', async () => {
  await setProfile(personalizedProfile);
  createTemplate.mockRejectedValueOnce(new Error('network down'));

  expect(await maybeSeedFirstTemplate()).toBeNull();

  const stored = JSON.parse(await AsyncStorage.getItem(PROFILE_KEY));
  expect(stored.seeded).toBeUndefined();

  // Next call (e.g. next screen focus) retries and succeeds.
  const tpl = await maybeSeedFirstTemplate();
  expect(tpl).toMatchObject({id: 'tpl-1'});
});
