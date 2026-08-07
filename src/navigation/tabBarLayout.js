/**
 * Floating tab-bar geometry.
 *
 * Lives in its own module with NO imports because both the navigator (which
 * draws the bar) and the Screen primitive (which reserves room for it) need
 * these numbers. Putting them in AppNavigator made a cycle —
 * AppNavigator → screens → components/ui → Screen → AppNavigator — which
 * happened to work only because the value is read at render time.
 *
 * The bar is absolutely positioned so it can float as a detached pill, which
 * means it occupies no layout space: a screen that does not add TAB_BAR_SPACE
 * below its content will have its last row hidden underneath the bar.
 */

/** Height of the pill itself. */
export const TAB_BAR_HEIGHT = 62;

/** Gap between the pill and the left/right screen edges. */
export const TAB_BAR_INSET = 16;

/** Gap between the pill and whatever it floats above (inset or screen edge). */
export const TAB_BAR_GAP = 14;

/**
 * What a tab-hosted screen should reserve below its content: the pill plus its
 * gap. Callers add the bottom safe-area inset themselves — only they know it.
 */
export const TAB_BAR_SPACE = TAB_BAR_HEIGHT + TAB_BAR_GAP;
