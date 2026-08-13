import {Platform} from 'react-native';

/**
 * Overlay typography — makes the web-exported arts render in their real faces.
 *
 * The web loads these families from Google Fonts / `public/fonts` and lets CSS
 * pick a weight from the family. React Native has no such cascade: a font is
 * addressed by ONE name, and react-native-svg passes `font-family` through more
 * or less verbatim. So `font-family="Sora" font-weight="600"` renders in the
 * system fallback, not Sora SemiBold — which is why every web overlay looked
 * wrong on mobile regardless of what was bundled.
 *
 * The fix is to collapse family + weight into the single PostScript name of a
 * bundled file (`Sora-SemiBold`). Those names are identical on both platforms:
 * iOS resolves the PostScript name from `UIAppFonts`, Android resolves the file
 * name under `assets/fonts/`. `assets/fonts/` is the source of truth for what
 * exists — a family listed here MUST have a matching file, or text silently
 * falls back again.
 *
 * Adding a font: drop the TTF in `assets/fonts/` named `<Base>-<Suffix>.ttf`,
 * add its weight here, then `npx react-native-asset` and rebuild natively
 * (a JS reload is not enough — the font has to be registered by the OS).
 */

/**
 * Bundled families: the PostScript base name plus the weights actually shipped.
 * Requested weights snap to the NEAREST available one rather than falling back
 * to the system face, so an art asking for Urbanist 400 gets Urbanist Medium
 * (the lightest bundled) instead of Helvetica.
 */
const FAMILIES = {
  sora: {base: 'Sora', weights: {400: 'Regular', 600: 'SemiBold', 700: 'Bold'}},
  unbounded: {
    base: 'Unbounded',
    weights: {400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold'},
  },
  urbanist: {
    base: 'Urbanist',
    weights: {500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold'},
  },
  montserrat: {
    base: 'Montserrat',
    weights: {400: 'Regular', 500: 'Medium', 600: 'SemiBold'},
  },
  roboto: {base: 'Roboto', weights: {400: 'Regular', 500: 'Medium', 700: 'Bold', 900: 'Black'}},
  bebasneue: {base: 'BebasNeue', weights: {400: 'Regular'}},
  exo2: {base: 'Exo2', weights: {400: 'Regular', 600: 'SemiBold'}},
  googlesansflex: {
    base: 'GoogleSansFlex',
    weights: {500: 'Medium', 600: 'SemiBold', 700: 'Bold'},
  },
  tomorrow: {
    base: 'Tomorrow',
    weights: {400: 'Regular', 600: 'SemiBold', 800: 'ExtraBold'},
  },
  dincondensed: {base: 'DINCondensed', weights: {700: 'Bold'}},
  dubai: {base: 'Dubai', weights: {500: 'Medium'}},
  // The only bundled face whose PostScript name is not `Base-Suffix`.
  mixivadusty: {base: 'MIXIVA-DUSTYdemo', weights: {400: ''}},
  // The app's own Inter, reused by the boards that ask for it. Its PostScript
  // names carry the optical size, hence the unusual base.
  inter: {
    base: 'Inter_18pt',
    weights: {400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black'},
  },
  // Stand-in for the commercial Jeko / Cera Pro faces. The WEB makes the same
  // substitution (lib/_svgs/_fonts/team-font.css maps both to Futura PT), so
  // matching it here is what keeps the two renderings identical rather than
  // inventing a different fallback.
  futurapt: {base: 'FuturaPT', weights: {600: 'Demi', 800: 'ExtraBold'}},
  splinesans: {base: 'SplineSans', weights: {600: 'SemiBold'}},
  splinesansmono: {base: 'SplineSansMono', weights: {700: 'Bold'}},
};

/**
 * How the arts actually spell these families, normalised. The exports carry
 * CSS-ish stacks (`'Exo 2', sans-serif`) and per-weight names
 * (`Tomorrow-SemiBold, Tomorrow`), so an alias may also IMPLY a weight — a tag
 * saying `font-family="Roboto-Medium"` with no `font-weight` still means 500.
 */
const ALIASES = {
  sora: {family: 'sora'},
  unbounded: {family: 'unbounded'},
  urbanist: {family: 'urbanist'},
  montserrat: {family: 'montserrat'},
  roboto: {family: 'roboto'},
  robotomedium: {family: 'roboto', weight: 500},
  robotobold: {family: 'roboto', weight: 700},
  robotoblack: {family: 'roboto', weight: 900},
  bebasneue: {family: 'bebasneue'},
  exo2: {family: 'exo2'},
  googlesansflex: {family: 'googlesansflex'},
  tomorrow: {family: 'tomorrow'},
  tomorrowregular: {family: 'tomorrow', weight: 400},
  tomorrowsemibold: {family: 'tomorrow', weight: 600},
  tomorrowextrabold: {family: 'tomorrow', weight: 800},
  dincondensed: {family: 'dincondensed', weight: 700},
  dincondensedbold: {family: 'dincondensed', weight: 700},
  dubai: {family: 'dubai', weight: 500},
  dubaimedium: {family: 'dubai', weight: 500},
  mixivadustydemo: {family: 'mixivadusty', weight: 400},
  inter: {family: 'inter'},
  interregular: {family: 'inter', weight: 400},
  jekobold: {family: 'futurapt', weight: 800},
  jekomedium: {family: 'futurapt', weight: 600},
  cerapro: {family: 'futurapt', weight: 600},
  futurapt: {family: 'futurapt'},
  splinesans: {family: 'splinesans'},
  splinesansmono: {family: 'splinesansmono'},
};

const normalize = s => String(s ?? '').toLowerCase().replaceAll(/[^\da-z]/g, '');

/** CSS keyword or number → a numeric weight. */
export function parseWeight(value) {
  const v = String(value ?? '').trim().toLowerCase();
  if (v === 'bold') return 700;
  if (v === 'normal' || v === '') return 400;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : 400;
}

/** The bundled weight closest to `want`, preferring the heavier on a tie. */
function nearestWeight(weights, want) {
  const available = Object.keys(weights).map(Number).sort((a, b) => a - b);
  let best = available[0];
  let bestDelta = Math.abs(best - want);
  for (const w of available) {
    const delta = Math.abs(w - want);
    if (delta < bestDelta || (delta === bestDelta && w > best)) {
      best = w;
      bestDelta = delta;
    }
  }
  return best;
}

/**
 * The bundled PostScript name for a `font-family` / `font-weight` pair, or null
 * when the family is not one we ship (Arial, `inherit`, anything unrecognised)
 * — the caller then leaves the attribute alone so the platform default applies.
 */
export function resolveFontFamily(family, weight) {
  const first = String(family ?? '').split(',')[0];
  const alias = ALIASES[normalize(first)];
  if (!alias) return null;
  const def = FAMILIES[alias.family];
  if (!def) return null;
  const want = alias.weight ?? parseWeight(weight);
  const suffix = def.weights[nearestWeight(def.weights, want)];
  return suffix ? `${def.base}-${suffix}` : def.base;
}

// Matches a `<text …>` or `<tspan …>` open tag (the only places a font-family
// appears in these exports).
const TEXTISH_TAG = /<(text|tspan)\b[^>]*>/g;

/**
 * Rewrite every `font-family` in an exported art to a bundled PostScript name.
 *
 * Only tags that CARRY a font-family are touched: a `<tspan>` without one
 * inherits from its `<text>` parent, which has already been rewritten, so
 * leaving it alone is what keeps inline runs in the right face. A tag with no
 * `font-weight` is treated as 400, matching CSS.
 *
 * Pure and idempotent: a rewritten name either is not an alias at all
 * (`Sora-SemiBold`) and so is skipped, or is one that already carries its own
 * weight (`Tomorrow-SemiBold`) and resolves back to itself.
 */
export function withOverlayFonts(xml) {
  if (!xml) return xml;
  return xml.replace(TEXTISH_TAG, tag => {
    const family = tag.match(/font-family="([^"]*)"/);
    if (!family) return tag;
    const weight = tag.match(/font-weight="([^"]*)"/);
    const resolved = resolveFontFamily(family[1], weight ? weight[1] : undefined);
    if (!resolved) return tag;
    return tag.replace(/font-family="[^"]*"/, `font-family="${resolved}"`);
  });
}

// ── The hand-built graphics' own faces ──────────────────────────────────────
//
// The exported arts name their faces inside the SVG and go through
// withOverlayFonts. The graphics drawn BY HAND in components/overlays and
// components/scoreboards have no XML to name a face in, so they used to import
// the APP's `FONT_FAMILY` / `FONT_DISPLAY` from theme/fonts.
//
// That coupling is a trap, and it sprang: swapping the app's body face to
// League Spartan silently restyled nineteen files' worth of burned-in broadcast
// graphics — output that goes to a real audience — because they were reading a
// UI token. These constants are the faces those graphics already had, pinned
// here so app typography and on-air typography can move independently.
//
// FAMILY names, not per-weight PostScript names: these files set `fontWeight`
// themselves, and only a family lets Android's res/font resource and iOS's
// family lookup pick the matching cut. Pinning a PostScript name would flatten
// every weight to one.
export const BROADCAST_BODY = Platform.select({
  ios: 'Inter 18pt',
  android: 'inter',
  default: 'sans-serif',
});
export const BROADCAST_DISPLAY = Platform.select({
  ios: 'Barlow Semi Condensed',
  android: 'barlow',
  default: 'sans-serif-condensed',
});
