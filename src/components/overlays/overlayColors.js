/**
 * Per-overlay colour slots — the mobile port of the web's overlay colour model
 * (`OBScoreboard_Frontend/lib/games.ts` OverlayConfig + `lib/overlay-colors.ts`).
 *
 * A catalog item declares named colour SLOTS:
 *   defaultColor       {c1: '#282828', …}          the art's own colours
 *   colorLabels        {c1: 'Panel', …}            human labels
 *   colorGroups        {Panels: ['c1','c2'], …}    grouping for the editor
 *   colorHiddenByGame  {badminton: ['c4'], …}      slots that don't apply to a sport
 *
 * An overlay INSTANCE stores only the slots the user changed, in `customColors`.
 * `resolveOverlayColors` merges the two, exactly like the web helper of the same
 * name, so an untouched instance renders the art's original palette.
 *
 * Slots are derived automatically for the web-exported SVG arts (they are raw
 * XML with inline `fill`/`stroke` literals, so there is nothing to hand-author);
 * hand-written boards declare their slots explicitly in the registry, where the
 * roles already have names.
 */

// Colour literals as they appear in the exported art.
const COLOR_ATTR = /(?:fill|stroke|stop-color)="((?:#[\da-fA-F]{3,8})|rgb\([^)]*\)|rgba\([^)]*\))"/g;

/** `rgb(40, 40, 40)` / `#282828` / `#fff` → a comparable `#rrggbb`. */
export function normalizeColor(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  if (v.toLowerCase() === 'transparent' || v.toLowerCase() === 'none') return 'transparent';
  const rgb = v.match(/^rgba?\(([^)]*)\)$/i);
  if (rgb) {
    const [r, g, b] = rgb[1].split(',').map(n => Math.max(0, Math.min(255, parseInt(n, 10) || 0)));
    return `#${[r, g, b].map(n => n.toString(16).padStart(2, '0')).join('')}`;
  }
  if (v.startsWith('#')) {
    const hex = v.slice(1);
    if (hex.length === 3) return `#${hex.split('').map(c => c + c).join('')}`.toLowerCase();
    // Drop an alpha byte — the editor's picker is opaque.
    if (hex.length === 8) return `#${hex.slice(0, 6)}`.toLowerCase();
    return `#${hex}`.toLowerCase();
  }
  return v.toLowerCase();
}

/**
 * Scan an exported SVG and turn its distinct colours into slots, in order of
 * first appearance so the ids are stable across rebuilds of this file.
 *
 * Returns `{defaultColor, colorLabels, colorGroups, literals}` where `literals`
 * maps a slot to every raw spelling of that colour in the art — recolouring has
 * to replace `rgb(40, 40, 40)` and `#282828` alike.
 *
 * Slots are grouped by what they paint: a colour used on `<text>`/`<tspan>`
 * lands in Text, everything else in Panels. That is a heuristic, but it gives
 * the editor the same "related colours sit together" shape the web hand-authors.
 */
export function deriveColorSlots(xml) {
  const bySlotHex = new Map(); // '#rrggbb' -> {literals:Set, onText:0, onShape:0}
  const order = [];

  COLOR_ATTR.lastIndex = 0;
  let m;
  while ((m = COLOR_ATTR.exec(xml))) {
    const literal = m[1];
    const hex = normalizeColor(literal);
    if (!hex) continue;
    if (!bySlotHex.has(hex)) {
      bySlotHex.set(hex, {literals: new Set(), onText: 0, onShape: 0});
      order.push(hex);
    }
    const entry = bySlotHex.get(hex);
    entry.literals.add(literal);
    // Is this attribute inside a <text …> / <tspan …> open tag?
    const tagStart = xml.lastIndexOf('<', m.index);
    const tag = xml.slice(tagStart, tagStart + 6);
    if (tag.startsWith('<text') || tag.startsWith('<tspan')) entry.onText += 1;
    else entry.onShape += 1;
  }

  const defaultColor = {};
  const colorLabels = {};
  const literals = {};
  const groups = {Panels: [], Text: []};
  let textN = 0;
  let panelN = 0;

  order.forEach((hex, i) => {
    const key = `c${i + 1}`;
    const entry = bySlotHex.get(hex);
    const isText = entry.onText > entry.onShape;
    defaultColor[key] = hex;
    literals[key] = [...entry.literals];
    if (isText) {
      textN += 1;
      colorLabels[key] = textN === 1 && entry.onText === 1 ? 'Text' : `Text ${textN}`;
      groups.Text.push(key);
    } else {
      panelN += 1;
      colorLabels[key] = panelN === 1 && entry.onShape === 1 ? 'Panel' : `Panel ${panelN}`;
      groups.Panels.push(key);
    }
  });

  const colorGroups = {};
  if (groups.Panels.length) colorGroups.Panels = groups.Panels;
  if (groups.Text.length) colorGroups.Text = groups.Text;

  return {defaultColor, colorLabels, colorGroups, literals};
}

/**
 * The colours an instance should render with: the item's defaults with the
 * instance's overrides on top. Port of the web's `resolveOverlayColors` — an
 * instance that has never been recoloured renders the art untouched.
 *
 * Lazy web arts do not carry `defaultColor` on the catalog item (deriving it
 * would parse the SVG at import). Hydrate from `component.colorSlots` the first
 * time colours are actually needed — inspector, burn-in — and cache on the item.
 */
export function overlayColorModel(item) {
  if (!item) return item;
  if (item.defaultColor && Object.keys(item.defaultColor).length) return item;
  const slots = item.component?.colorSlots;
  if (!slots?.defaultColor || !Object.keys(slots.defaultColor).length) return item;
  item.defaultColor = slots.defaultColor;
  item.colorLabels = item.colorLabels || slots.colorLabels;
  item.colorGroups = item.colorGroups || slots.colorGroups;
  item.colorLiterals = item.colorLiterals || slots.literals;
  return item;
}

export function resolveOverlayColors(item, instance) {
  const model = overlayColorModel(item);
  const defaults = model?.defaultColor;
  const custom = instance?.customColors;
  if (!defaults && !custom) return null;
  if (!custom || Object.keys(custom).length === 0) return defaults ?? null;
  return {...(defaults || {}), ...custom};
}

/**
 * Slots hidden for the current sport. This is the literal "overlays adjust
 * according to the game" rule: a board that shows a tiebreak chip in padel has
 * no such chip in badminton, so its colour has nothing to point at and is
 * withheld rather than shown as a control with no effect.
 */
export function hiddenColorKeys(item, sport) {
  const map = item?.colorHiddenByGame;
  if (!map || !sport) return null;
  const keys = map[sport];
  return keys?.length ? new Set(keys) : null;
}

/**
 * Strip a group's name off the front of a slot label so the editor reads
 * "Primary" under a "Team A" heading rather than "Team A Primary". Ported
 * verbatim in behaviour from the web modal, including the word-boundary guard
 * that stops "Accent" turning "Accents" into a dangling "s".
 */
export function stripGroupPrefix(label, groupLabel) {
  const trimmedLabel = String(label ?? '').trim();
  const trimmedGroup = String(groupLabel ?? '').trim();
  if (!trimmedGroup) return trimmedLabel;
  if (!trimmedLabel.toLowerCase().startsWith(trimmedGroup.toLowerCase())) return trimmedLabel;
  const nextChar = trimmedLabel.charAt(trimmedGroup.length);
  if (nextChar && /[\p{L}\p{N}]/u.test(nextChar)) return trimmedLabel;
  let remainder = trimmedLabel.slice(trimmedGroup.length).trimStart();
  if (remainder.startsWith('-') || remainder.startsWith(':')) remainder = remainder.slice(1).trimStart();
  return remainder || trimmedLabel;
}

/**
 * The editor model: colour slots arranged into their groups, with the slots
 * that don't apply to `sport` removed and any group left empty dropped. Slots
 * the item never grouped fall into a trailing "Other" group, as on the web.
 *
 * Returns `[]` when the overlay exposes no colours at all, which the inspector
 * reads as "this graphic isn't recolourable".
 */
export function groupedColorSlots(item, colors, sport) {
  if (!colors || Object.keys(colors).length === 0) return [];
  const model = overlayColorModel(item) || item;
  const hidden = hiddenColorKeys(model, sport);
  const labels = model?.colorLabels || {};
  const isAllowed = key => !hidden?.has(key) && colors[key] !== undefined;

  const used = new Set();
  const groups = [];

  for (const [groupLabel, keys] of Object.entries(model?.colorGroups || {})) {
    const items = [];
    for (const key of keys) {
      if (!isAllowed(key)) continue;
      used.add(key);
      const fullLabel = labels[key] ?? key.toUpperCase();
      items.push({
        key,
        fullLabel,
        label: stripGroupPrefix(fullLabel, groupLabel),
        value: colors[key],
      });
    }
    if (items.length) groups.push({groupLabel, items});
  }

  const ungrouped = Object.keys(colors)
    .filter(key => !used.has(key) && isAllowed(key))
    .map(key => {
      const fullLabel = labels[key] ?? key.toUpperCase();
      return {key, fullLabel, label: fullLabel, value: colors[key]};
    });
  if (ungrouped.length) groups.push({groupLabel: 'Other', items: ungrouped});

  return groups;
}

/**
 * An SvgArt transform that repaints a derived-slot art. Only slots the user
 * actually moved off the default are substituted, so an untouched overlay costs
 * nothing and renders byte-identical art.
 *
 * Replacement is anchored to the `="…"` attribute form, so a colour literal can
 * never be matched inside an id, a font name or a path's data.
 */
export function recolorTransform(item, colors) {
  const literals = item?.colorLiterals;
  const defaults = item?.defaultColor;
  if (!literals || !colors || !defaults) return null;

  const swaps = [];
  for (const [key, forms] of Object.entries(literals)) {
    const next = colors[key];
    if (next === undefined) continue;
    if (normalizeColor(next) === normalizeColor(defaults[key])) continue;
    const value = normalizeColor(next) === 'transparent' ? 'none' : next;
    for (const form of forms) swaps.push([`="${form}"`, `="${value}"`]);
  }
  if (!swaps.length) return null;

  return s => {
    let out = s;
    for (const [find, replace] of swaps) out = out.split(find).join(replace);
    return out;
  };
}
