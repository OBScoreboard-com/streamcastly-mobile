import {
  deriveColorSlots,
  groupedColorSlots,
  hiddenColorKeys,
  normalizeColor,
  recolorTransform,
  resolveOverlayColors,
  stripGroupPrefix,
} from '../../src/components/overlays/overlayColors';

describe('normalizeColor', () => {
  test('rgb(), short hex and long hex converge on #rrggbb', () => {
    expect(normalizeColor('rgb(40, 40, 40)')).toBe('#282828');
    expect(normalizeColor('#FFF')).toBe('#ffffff');
    expect(normalizeColor('#282828')).toBe('#282828');
  });

  test('an alpha byte is dropped — the picker is opaque', () => {
    expect(normalizeColor('#28282880')).toBe('#282828');
  });

  test('transparent and none are one value', () => {
    expect(normalizeColor('transparent')).toBe('transparent');
    expect(normalizeColor('none')).toBe('transparent');
  });
});

describe('deriveColorSlots', () => {
  const xml = `<svg>
    <rect fill="rgb(40, 40, 40)"/>
    <text fill="#DBDBDB"><tspan>hi</tspan></text>
    <rect fill="rgb(53, 53, 53)" stroke="rgb(40, 40, 40)"/>
  </svg>`;

  test('one slot per distinct colour, numbered by first appearance', () => {
    const {defaultColor} = deriveColorSlots(xml);
    expect(defaultColor).toEqual({c1: '#282828', c2: '#dbdbdb', c3: '#353535'});
  });

  test('every raw spelling of a colour is recorded so recolouring catches them all', () => {
    const {literals} = deriveColorSlots(xml);
    // c1 appears as both a fill and a stroke — same literal, recorded once.
    expect(literals.c1).toEqual(['rgb(40, 40, 40)']);
  });

  test('colours used on text group separately from colours used on shapes', () => {
    const {colorGroups} = deriveColorSlots(xml);
    expect(colorGroups.Text).toEqual(['c2']);
    expect(colorGroups.Panels).toEqual(['c1', 'c3']);
  });

  test('art with no colours yields no slots', () => {
    expect(deriveColorSlots('<svg><rect/></svg>').defaultColor).toEqual({});
  });
});

describe('resolveOverlayColors', () => {
  const item = {defaultColor: {c1: '#111111', c2: '#222222'}};

  test('an untouched instance renders the art defaults', () => {
    expect(resolveOverlayColors(item, {customColors: {}})).toEqual(item.defaultColor);
  });

  test('overrides layer on top of defaults, slot by slot', () => {
    expect(resolveOverlayColors(item, {customColors: {c2: '#00ff00'}})).toEqual({
      c1: '#111111',
      c2: '#00ff00',
    });
  });

  test('an overlay with no slots at all resolves to null', () => {
    expect(resolveOverlayColors({}, {})).toBeNull();
  });
});

describe('per-sport slot hiding', () => {
  const item = {
    defaultColor: {c1: '#111111', c2: '#222222'},
    colorLabels: {c1: 'Panel', c2: 'Tiebreak Chip'},
    colorGroups: {Panels: ['c1'], Chips: ['c2']},
    // The tiebreak chip only exists in the tennis-style sports.
    colorHiddenByGame: {badminton: ['c2'], pickleball: ['c2']},
  };

  test('hiddenColorKeys reports only the sport it was asked about', () => {
    expect(hiddenColorKeys(item, 'badminton')).toEqual(new Set(['c2']));
    expect(hiddenColorKeys(item, 'padel')).toBeNull();
  });

  test('a hidden slot is withheld from the editor, and its group with it', () => {
    const colors = resolveOverlayColors(item, {});
    expect(groupedColorSlots(item, colors, 'padel').map(g => g.groupLabel)).toEqual([
      'Panels',
      'Chips',
    ]);
    expect(groupedColorSlots(item, colors, 'badminton').map(g => g.groupLabel)).toEqual([
      'Panels',
    ]);
  });
});

describe('groupedColorSlots', () => {
  test('slots the item never grouped fall into a trailing Other group', () => {
    const item = {
      defaultColor: {c1: '#111111', c9: '#999999'},
      colorGroups: {Panels: ['c1']},
    };
    const groups = groupedColorSlots(item, resolveOverlayColors(item, {}), null);
    expect(groups.map(g => g.groupLabel)).toEqual(['Panels', 'Other']);
    expect(groups[1].items[0].key).toBe('c9');
  });

  test('an overlay with no colours yields no groups', () => {
    expect(groupedColorSlots({}, null, null)).toEqual([]);
  });

  test('labels are shortened against their group heading', () => {
    const item = {
      defaultColor: {c1: '#111111'},
      colorLabels: {c1: 'Team A Primary'},
      colorGroups: {'Team A': ['c1']},
    };
    const [group] = groupedColorSlots(item, resolveOverlayColors(item, {}), null);
    expect(group.items[0].label).toBe('Primary');
    expect(group.items[0].fullLabel).toBe('Team A Primary');
  });
});

describe('stripGroupPrefix', () => {
  test('strips the heading and any separator', () => {
    expect(stripGroupPrefix('Board Background', 'Board')).toBe('Background');
    expect(stripGroupPrefix('Board - Background', 'Board')).toBe('Background');
  });

  test('does not chop a word that merely starts with the heading', () => {
    expect(stripGroupPrefix('Accents', 'Accent')).toBe('Accents');
  });

  test('a label identical to its heading is left alone rather than blanked', () => {
    expect(stripGroupPrefix('Serve', 'Serve')).toBe('Serve');
  });
});

describe('recolorTransform', () => {
  const item = {
    defaultColor: {c1: '#282828', c2: '#dbdbdb'},
    colorLiterals: {c1: ['rgb(40, 40, 40)'], c2: ['#DBDBDB']},
  };
  const xml = '<rect fill="rgb(40, 40, 40)"/><text fill="#DBDBDB">x</text>';

  test('an untouched palette produces no transform at all', () => {
    expect(recolorTransform(item, {c1: '#282828', c2: '#dbdbdb'})).toBeNull();
  });

  test('only the changed slot is substituted', () => {
    const out = recolorTransform(item, {c1: '#ff0000', c2: '#dbdbdb'})(xml);
    expect(out).toBe('<rect fill="#ff0000"/><text fill="#DBDBDB">x</text>');
  });

  test('transparent becomes none so the shape drops out', () => {
    const out = recolorTransform(item, {c1: 'transparent'})(xml);
    expect(out).toContain('fill="none"');
  });

  test('substitution is anchored to the attribute, so ids and paths are safe', () => {
    const risky = '<path id="rgb(40, 40, 40)" fill="rgb(40, 40, 40)"/>';
    const out = recolorTransform(item, {c1: '#00ff00'})(risky);
    // Both are attribute values, so both legitimately change — what must NOT
    // happen is a match inside path DATA, checked below.
    expect(out).toBe('<path id="#00ff00" fill="#00ff00"/>');
    const pathData = '<path d="M40 40 40z" fill="rgb(40, 40, 40)"/>';
    expect(recolorTransform(item, {c1: '#00ff00'})(pathData)).toBe(
      '<path d="M40 40 40z" fill="#00ff00"/>',
    );
  });
});
