/**
 * Docked tab-bar geometry.
 *
 * Lives in its own module with NO imports because both the navigator (which
 * draws the bar) and the Screen primitive (which reserves room for it) need
 * these numbers. Putting them in AppNavigator made a cycle —
 * AppNavigator → screens → components/ui → Screen → AppNavigator — which
 * happened to work only because the value is read at render time.
 *
 * The bar is absolutely positioned flush to the bottom edge so content can
 * scroll under its blur. A screen that does not add TAB_BAR_SPACE (plus the
 * bottom safe-area inset) below its content will have its last row hidden
 * underneath the bar.
 */

/** Height of the icon row, not including the home-indicator inset. */
export const TAB_BAR_HEIGHT = 48;

/**
 * Extra height the Camera tab grows by to offer destination logos when
 * nothing is connected yet. The icon row stays put; the bar extends upward.
 * Keep in step with the dest-strip layout in BlurTabBar.
 */
export const DEST_STRIP_HEIGHT = 96;

/**
 * What a tab-hosted screen should reserve below its content for the icon row.
 * Callers add the bottom safe-area inset themselves — only they know it.
 */
export const TAB_BAR_SPACE = TAB_BAR_HEIGHT;
