import {Image} from 'react-native';

/**
 * Raster assets the exported arts reference by WEB SERVER path.
 *
 * Several arts embed `<image href="/images/bg/…">` — fine in the browser, dead
 * in the app bundle. The reference simply renders nothing, so the graphic loses
 * whole layers without any error: `title-fullscreen-pink-gray` and its two
 * siblings were drawing their text and shapes over an empty background instead
 * of the pink-grey gradient the web shows.
 *
 * This maps the web path to a bundled asset. Anything not listed keeps its
 * original href, so an unknown reference degrades exactly as before rather than
 * being silently blanked.
 *
 * The source is a 1MB WebP. iOS has no native WebP decoder, so it ships here as
 * a PNG downscaled to the art's own box (1752px wide) — larger would cost
 * bundle size for pixels the frame cannot show.
 */
const uri = mod => Image.resolveAssetSource(mod)?.uri ?? null;

const BY_WEB_PATH = {
  '/images/bg/pink-gray-gradient-bg.webp': uri(require('./pink-gray-gradient-bg.png')),
};

/** The bundled URI for a web asset path, or null when we do not ship it. */
export function resolveOverlayImage(webPath) {
  return BY_WEB_PATH[webPath] ?? null;
}

/** Every web path this module can resolve — used by the drift guard. */
export const KNOWN_WEB_IMAGE_PATHS = Object.keys(BY_WEB_PATH);
