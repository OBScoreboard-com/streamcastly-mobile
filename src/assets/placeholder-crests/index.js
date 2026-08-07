import {Image} from 'react-native';

/**
 * Placeholder crests — a direct port of the web's `lib/placeholder-crests.ts`,
 * using the web's own image files.
 *
 * The web shows a sport-appropriate crest whenever the user hasn't set one, and
 * its overlays bake those paths straight into the exported art
 * (`href="/placeholder-crests/brazil.png"`). Those are server paths, so on
 * mobile they resolved to nothing and the badge slot rendered empty.
 *
 * Only the `default` pair is shipped: every sport this app supports — padel,
 * tennis, badminton, pickleball, table tennis — falls into the web's default
 * bucket, so Brazil / Spain is what the web actually renders for all of them.
 * The rest of the web's map (Man United, Kerry, Bulls…) belongs to sports the
 * app doesn't have; the table below keeps their keys so adding a sport is a
 * one-line change and the intent stays visible.
 */

// react-native-svg needs a URI string for an <Image href>, and the arts are raw
// XML, so a bundled asset has to be resolved to its URI rather than passed as a
// require() handle.
const uri = mod => Image.resolveAssetSource(mod)?.uri ?? null;

const BRAZIL = uri(require('./brazil.png'));
const SPAIN = uri(require('./spain.png'));

/**
 * Sport → [team A crest, team B crest]. Mirrors the web's MAP. Sports the app
 * does not support are listed as null so it is obvious they are unshipped
 * rather than forgotten — they fall through to the default pair.
 */
const MAP = {
  // Shipped: every sport this app has resolves here, exactly as on the web.
  default: [BRAZIL, SPAIN],
  // The web's other pairs, for sports mobile does not support.
  soccer: null,
  gaa: null,
  'american-football': null,
  basketball: null,
  darts: null,
  pool: null,
};

/** Web parity: lowercase, trim, spaces to hyphens. */
function normalizeGameType(gameType) {
  if (!gameType) return 'default';
  return String(gameType).toLowerCase().trim().replaceAll(/\s+/g, '-');
}

/** The placeholder crest for a sport and side (0 = team A, 1 = team B). */
export function getPlaceholderCrest(gameType, teamIndex) {
  const pair = MAP[normalizeGameType(gameType)] ?? MAP.default;
  return (pair ?? MAP.default)[teamIndex];
}

/**
 * The crest to render, with the web's three-way semantics preserved:
 *
 *   null       the user REMOVED the crest      -> undefined (draw nothing)
 *   '' / undef never set                       -> the sport placeholder
 *   'url'      a real crest                    -> itself
 *
 * The null case is the one worth keeping: it is what lets an operator turn a
 * badge off, and collapsing it into "falsy means placeholder" would make that
 * impossible.
 */
export function resolveCrest(crest, gameType, teamIndex) {
  if (crest === null) return undefined;
  return crest || getPlaceholderCrest(gameType, teamIndex);
}

export {BRAZIL as PLACEHOLDER_CREST_A, SPAIN as PLACEHOLDER_CREST_B};
