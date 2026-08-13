import React from 'react';
import {View, StyleSheet, Platform} from 'react-native';
import {BlurView} from '@react-native-community/blur';
import {useTheme} from '../../theme/ThemeContext';

/**
 * The SURFACE of a modal or sheet: a real blur material with a tint over it, so
 * the panel is frosted glass and the screen behind shows faintly through it.
 *
 * Drop-in for a panel's outer `<View>`. Move the layout to `style` and delete
 * the `backgroundColor` — this supplies it:
 *
 *     <View style={[styles.panel, {backgroundColor: t.elevated, ...}]}>
 *     <FrostedPanel style={[styles.panel, {borderColor: t.hairline, ...}]}>
 *
 * THE BACKDROP BEHIND IT STAYS A PLAIN DIM. Blurring both would leave nothing
 * for the panel to defocus — it would be frosting a flat wash — and the panel
 * would dissolve into its own backdrop. The dim is also deliberately not opaque,
 * because a panel's blur is only visible if there is something behind it worth
 * blurring.
 *
 * TWO LAYERS, NOT ONE. The blur alone is not a background: it defocuses what is
 * behind, it does not guarantee contrast, and a form full of 15pt labels over an
 * arbitrary screen is exactly where that shows. The tint (`panelTint`) is what
 * the content actually sits on. Its density is the one number to tune here: too
 * light and text starts fighting whatever is behind, too heavy and the blur
 * stops being visible at all and you have painted a panel.
 *
 * WHY THE BLUR IS A CHILD AND NOT A BACKGROUND. A View's own `backgroundColor`
 * paints UNDER its children, so a tint set that way would sit beneath the
 * material and do nothing. Both layers are absolutely-positioned siblings drawn
 * in order, with the children on top.
 *
 * WHY THE CLIP IS ITS OWN VIEW. `overflow: 'hidden'` on the panel would kill its
 * iOS shadow — the two cannot live on one view. So the panel keeps its shadow,
 * padding and layout, and a separate absolutely-filled view carries the rounded
 * clip and the two material layers. That view has to be told the panel's radius,
 * which is read back out of the flattened style below.
 */

/**
 * Deliberately NOT gated on detecting the native view. `BlurView` is a Fabric
 * codegen component and `UIManager.hasViewManagerConfig` reads the legacy view
 * registry, so it answers "no" under the New Architecture even when the blur
 * works — which silently disabled it once already in the tab bar. Which tint to
 * use is decided from the PLATFORM, never from detection.
 */
const BLURS = Platform.OS === 'ios';

/**
 * ONE BLUR RECIPE, shared with the Go Live side panes (see GoLiveScreen — it
 * imports these). Exported rather than duplicated so "modals look like the
 * panes" cannot quietly stop being true.
 *
 * `dark`/`light`, NOT one of UIKit's materials. The first version of this panel
 * used `thickMaterial`, which is the densest material there is: it carries so
 * much of its own plate that it hides almost everything behind it and reads as
 * flat grey. These older blur styles are a genuine strong defocus — shape and
 * colour still come through, they are just unreadable — which is the effect the
 * side panes have and the reason this was changed to match them.
 */
export const PANEL_BLUR_AMOUNT = 22;
export const panelBlurType = isDark => (isDark ? 'dark' : 'light');

/** The radius keys a panel might set, copied onto the clipping layer so the
 *  material follows the panel's corners instead of squaring them off. */
const RADIUS_KEYS = [
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
];

/**
 * `tone="dark"` forces the dark material whatever the app theme is — for the
 * LIVE screen, which stays dark and unthemed by design (CLAUDE.md → Theming).
 * A light material there would wash the camera feed behind the sheet.
 */
const FORCED_DARK = {panelTint: 'rgba(6,9,13,0.62)', panelSolid: '#151C24'};

export default function FrostedPanel({tone = 'auto', intensity = PANEL_BLUR_AMOUNT, style, children, ...rest}) {
  const {palette} = useTheme();
  const dark = tone === 'dark';
  const t = dark ? {...palette, ...FORCED_DARK, isDark: true} : palette;

  const flat = StyleSheet.flatten(style) || {};
  const radius = {};
  for (const key of RADIUS_KEYS) {
    if (flat[key] != null) radius[key] = flat[key];
  }

  return (
    <View style={style} {...rest}>
      <View style={[StyleSheet.absoluteFill, radius, styles.clip]} pointerEvents="none">
        {BLURS ? (
          <BlurView
            style={StyleSheet.absoluteFill}
            blurType={panelBlurType(t.isDark)}
            blurAmount={intensity}
            reducedTransparencyFallbackColor={t.panelSolid}
          />
        ) : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            {backgroundColor: BLURS ? t.panelTint : t.panelSolid},
          ]}
        />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({clip: {overflow: 'hidden'}});
