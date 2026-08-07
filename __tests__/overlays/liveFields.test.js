import {
  CATALOG,
  getCatalogItem,
  hasLiveTextFields,
  liveFieldSource,
  liveFieldValue,
  resolveOverlayFields,
} from '../../src/components/overlays/catalog';

const inst = (id, over = {}) => ({
  instanceId: 'x',
  catalogId: id,
  fields: Object.fromEntries((getCatalogItem(id)?.fields || []).map(f => [f.key, f.default])),
  ...over,
});

describe('liveFieldValue', () => {
  test('matchup joins both team names the way the web does', () => {
    expect(liveFieldValue('matchup', 'Alice', 'Bob')).toBe('Alice VS Bob');
  });

  test('per-side sources return one name', () => {
    expect(liveFieldValue('teamA', 'Alice', 'Bob')).toBe('Alice');
    expect(liveFieldValue('teamB', 'Alice', 'Bob')).toBe('Bob');
  });

  test('falls back to placeholders rather than rendering blank', () => {
    expect(liveFieldValue('matchup', '', '')).toBe('Team A VS Team B');
  });
});

describe('matchup lower third follows the match', () => {
  const ID = 'web-black-gray';

  test('the overlay is registered as live-bound', () => {
    expect(hasLiveTextFields(ID)).toBe(true);
    expect(liveFieldSource(ID, 'f1')).toBe('matchup');
  });

  // The bug: the extraction baked "PLAYER A VS PLAYER B" into the instance, so
  // the card showed that string no matter who was playing.
  test('renders the live teams, NOT the extracted placeholder', () => {
    const out = resolveOverlayFields(getCatalogItem(ID), inst(ID), {
      teamA: 'Alice',
      teamB: 'Bob',
    });
    expect(out.f1).toBe('Alice VS Bob');
    expect(out.f1).not.toMatch(/PLAYER A/i);
  });

  test('names track a later team change', () => {
    const item = getCatalogItem(ID);
    const i = inst(ID);
    expect(resolveOverlayFields(item, i, {teamA: 'Alice', teamB: 'Bob'}).f1).toBe('Alice VS Bob');
    expect(resolveOverlayFields(item, i, {teamA: 'Carol', teamB: 'Dan'}).f1).toBe('Carol VS Dan');
  });

  test('typed text is ignored until the overlay is switched to Custom', () => {
    const item = getCatalogItem(ID);
    const typed = inst(ID, {fields: {f1: 'MY OWN TITLE'}});
    expect(resolveOverlayFields(item, typed, {teamA: 'Alice', teamB: 'Bob'}).f1).toBe(
      'Alice VS Bob',
    );
  });

  test('Custom uses the typed text — the web gate', () => {
    const item = getCatalogItem(ID);
    const typed = inst(ID, {useCustomTeamNames: true, fields: {f1: 'MY OWN TITLE'}});
    expect(resolveOverlayFields(item, typed, {teamA: 'Alice', teamB: 'Bob'}).f1).toBe(
      'MY OWN TITLE',
    );
  });

  test('Custom with an empty box falls back to the match, not to blank', () => {
    const item = getCatalogItem(ID);
    const empty = inst(ID, {useCustomTeamNames: true, fields: {f1: '   '}});
    expect(resolveOverlayFields(item, empty, {teamA: 'Alice', teamB: 'Bob'}).f1).toBe(
      'Alice VS Bob',
    );
  });

  test('non-live fields on the same overlay keep their stored text', () => {
    const item = getCatalogItem(ID);
    const i = inst(ID, {fields: {f1: 'x', f2: 'Saturday 7pm'}});
    expect(resolveOverlayFields(item, i, {teamA: 'A', teamB: 'B'}).f2).toBe('Saturday 7pm');
  });
});

describe('fullscreen title cards bind one field per side', () => {
  const ID = 'web-title-fullscreen-blue-gray';

  test('each side resolves to its own team', () => {
    const out = resolveOverlayFields(getCatalogItem(ID), inst(ID), {
      teamA: 'Alice',
      teamB: 'Bob',
    });
    expect(out.f2).toBe('Alice');
    expect(out.f3).toBe('Bob');
  });

  test('the static VS/title fields are untouched', () => {
    const out = resolveOverlayFields(getCatalogItem(ID), inst(ID), {teamA: 'A', teamB: 'B'});
    expect(out.f1).toBe('VS');
  });
});

describe('overlays with no live binding are unaffected', () => {
  test('an announcement keeps exactly what was typed', () => {
    const ID = 'web-blue-announcement';
    expect(hasLiveTextFields(ID)).toBe(false);
    const out = resolveOverlayFields(getCatalogItem(ID), inst(ID, {fields: {f1: 'Hello'}}), {
      teamA: 'Alice',
      teamB: 'Bob',
    });
    expect(out.f1).toBe('Hello');
  });

  test('a missing field falls back to its catalog default', () => {
    const ID = 'web-blue-announcement';
    const item = getCatalogItem(ID);
    const out = resolveOverlayFields(item, {fields: {}}, {});
    expect(out.f1).toBe(item.fields.find(f => f.key === 'f1').default);
  });
});

// Guard: anything still shipping a team placeholder as a plain field is a card
// that will show "PLAYER A VS PLAYER B" on air forever.
describe('no visible overlay ships an unbound team placeholder', () => {
  test('every team-ish default is live-bound', () => {
    const offenders = [];
    for (const item of CATALOG.filter(o => !o.hidden)) {
      for (const f of item.fields || []) {
        const looksLikeTeam = /player\s*[ab]\b|^team\s*[ab]$/i.test(String(f.default || ''));
        if (looksLikeTeam && !liveFieldSource(item.id, f.key)) {
          offenders.push(`${item.id}.${f.key} = "${f.default}"`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('live-bound overlays expose the override toggle', () => {
  test.each(CATALOG.filter(o => hasLiveTextFields(o.id)).map(o => o.id))(
    '%s advertises hasCustomTeamNames',
    id => {
      expect(getCatalogItem(id).configs?.hasCustomTeamNames).toBe(true);
    },
  );
});
