import React, {useEffect, useRef, useState} from 'react';
import {View, Text, TouchableOpacity, StyleSheet, Platform} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {BlurView} from '@react-native-community/blur';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import {useTheme} from '../theme/ThemeContext';
import {TAB_BAR_HEIGHT, TAB_BAR_INSET, TAB_BAR_GAP} from './tabBarLayout';

/**
 * Floating FROSTED tab bar.
 *
 * Written as a CUSTOM tabBar rather than styled through `tabBarStyle`, because
 * the navigator composes its own height and safe-area padding on top of
 * whatever you pass it. A detached pill needs exact geometry, and fighting that
 * math is what pushed the pill's bottom corners off the bottom of the screen.
 * Owning the view means the numbers here are the numbers on screen.
 *
 * ── THE DESIGN, AND WHAT IT REPLACED ─────────────────────────────────────────
 *
 * This was a "liquid glass" bar: on top of the blur sat a sheen gradient (light
 * catching the upper curve), an interior depth gradient (mass toward the lower
 * edge), a bright top-only rim highlight, and a selection "droplet" with a rim
 * of its own — a lens of glass sliding through a pane of glass. Six layers, all
 * of them simulating light falling on an object that is not there.
 *
 * It is a frosted panel now, by request. The rule that replaced all of it:
 *
 *   THE BLUR IS THE MATERIAL. Nothing on top of it pretends to be lit.
 *
 * Which leaves four layers, and each one has a job no other layer can do:
 *
 *   1. the BLUR — a real backdrop blur (UIVisualEffectView, via
 *      @react-native-community/blur). Content behind is genuinely defocused and
 *      shifts as a list scrolls under it. This is the whole effect;
 *   2. one SCRIM over it (`barScrim`), which is what the icons and labels
 *      actually sit on. A blur alone is not a legibility guarantee — it
 *      defocuses contrast, it does not remove it, and a white shirt scrolling
 *      under an 11pt label will still win;
 *   3. one EDGE (`barEdge`), uniform and quiet, so the panel has a boundary
 *      against a busy photo. Uniform is the point: a top-only bright line is a
 *      rim highlight, and a rim highlight is the light model coming back;
 *   4. the INDICATOR — a flat chip that springs between slots. Motion is kept
 *      because it is genuinely useful (the eye follows the move and knows where
 *      selection went) and it is the one thing here that costs nothing to read.
 *      Flat fill only: no border, no rim, no gradient.
 *
 * Depth comes from the SHADOW alone, and it is a contact shadow — short offset,
 * tight radius. The old one was wide and faint because glass hovers; a frosted
 * panel sits on the content, and reading like it does is what stops it looking
 * like a sticker.
 *
 * EVERY TAB IS THE SAME KIND OF CONTROL. The Go Live slot used to be a raised
 * accent circle overhanging the pill's top edge, with its own gradient stack,
 * glow and press-squash. Also removed by request: five identical items, and the
 * indicator is the only thing that marks selection.
 *
 * ANDROID skips the blur and takes a near-opaque panel (`barSolid`) instead.
 * The library's Android path blurs by snapshotting the view tree every frame,
 * which costs real frames while a list scrolls underneath — and the Streams list
 * is the screen this bar sits on. iOS's UIVisualEffectView is GPU-composited and
 * effectively free, so the split is about cost, not effort. All motion runs
 * through Reanimated on the UI thread, so that part is identical on both.
 */

/**
 * Real backdrop blur is iOS-only here — see the note above.
 *
 * Deliberately NOT gated on detecting the native view. `BlurView` is a Fabric
 * codegen component, and `UIManager.hasViewManagerConfig` reads the legacy view
 * registry, so it answers "no" under the New Architecture even when the blur
 * works perfectly — which silently disabled it. Which panel colour to use is
 * decided from the platform, never from detection, because that detection was
 * wrong once and the bar rendered as a 12% wash and disappeared.
 */
const BLURS = Platform.OS === 'ios';

// One spring for the whole bar. Slightly firmer than the old "wet" tuning: the
// droplet was liquid and wanted a visible overshoot, whereas a flat chip that
// wobbles just looks loose. This settles with the barest overshoot — enough to
// feel sprung, not enough to notice as a bounce.
const FLOW_SPRING = {damping: 20, stiffness: 260, mass: 0.7};

// The indicator's inset from its slot and its height inside the 62pt pill.
// Deliberately smaller than the old lens, which was 52pt tall and nearly filled
// the bar: at that size a flat fill stops reading as a marker on the panel and
// starts reading as a second panel.
const INDICATOR_INSET = 8;
const INDICATOR_HEIGHT = 46;
// A soft rectangle, not a capsule. House rule (CLAUDE.md → Shape and depth):
// `borderRadius: 999` is reserved for things where "pill" carries meaning —
// badges, dots, crests. A selection chip is not one of them, and the contrast
// with the fully-rounded bar around it is what makes it read as *in* the bar.
const INDICATOR_RADIUS = 14;

/**
 * The sliding selection chip. Lives INSIDE the panel so the pill's rounded
 * corners clip it at the extremes. Position is driven off the measured panel
 * width — never a hardcoded slot width — so rotation and tablet widths stay
 * correct.
 */
function Indicator({slotWidth, focusedIndex, fill}) {
  const x = useSharedValue(0);
  // First position after measurement is a JUMP, not a spring — otherwise the
  // chip visibly flies in from the left corner on mount.
  const placedRef = useRef(false);

  useEffect(() => {
    if (!slotWidth) return;
    const target = focusedIndex * slotWidth + INDICATOR_INSET;
    if (!placedRef.current) {
      placedRef.current = true;
      x.value = target;
      return;
    }
    x.value = withSpring(target, FLOW_SPRING);
  }, [slotWidth, focusedIndex, x]);

  const style = useAnimatedStyle(() => ({transform: [{translateX: x.value}]}));

  if (!slotWidth) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.indicator,
        {width: slotWidth - INDICATOR_INSET * 2, backgroundColor: fill},
        style,
      ]}
    />
  );
}

/** One tab. Focus lifts the icon a hair on the same spring as the indicator, so
 * glyph and chip arrive together rather than as two separate events. */
function TabItem({focused, tint, label, icon, onPress, onLongPress, a11yLabel}) {
  const focus = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    focus.value = withSpring(focused ? 1 : 0, FLOW_SPRING);
  }, [focused, focus]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      {translateY: -2 * focus.value},
      {scale: 1 + 0.05 * focus.value},
    ],
  }));

  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{selected: focused}}
      accessibilityLabel={a11yLabel}
      style={styles.item}>
      <Animated.View style={iconStyle}>{icon}</Animated.View>
      <Text
        numberOfLines={1}
        style={[styles.label, focused && styles.labelOn, {color: tint}]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export default function BlurTabBar({state, descriptors, navigation, renderIcon}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);

  const routeCount = state.routes.length;
  const slotWidth = routeCount ? barWidth / routeCount : 0;

  return (
    <View
      onLayout={e => setBarWidth(e.nativeEvent.layout.width)}
      style={[
        styles.dock,
        {
          left: TAB_BAR_INSET,
          right: TAB_BAR_INSET,
          bottom: Math.max(insets.bottom, TAB_BAR_GAP),
          height: TAB_BAR_HEIGHT,
          shadowColor: t.shadow,
        },
      ]}
      // box-none so a tap on the transparent margin either side of the pill
      // reaches the screen underneath rather than being swallowed by the dock.
      pointerEvents="box-none">
      {/* ── The panel. Clipped to the pill so the blur and the indicator both
          follow its curve; the row of items is a SIBLING, not a child, so a
          focused item is never cut by this overflow. ── */}
      {/* Layer order is explicit — every layer is a sibling drawn in sequence.
          Relying on `backgroundColor` for the scrim would paint it BELOW the
          blur (a View's background sits under its children), which is the
          opposite of what a scrim is for. */}
      <View style={[styles.panel, {borderColor: t.barEdge}]}>
        {BLURS ? (
          <BlurView
            style={StyleSheet.absoluteFill}
            // thinMaterial, one step denser than the ultraThin the glass build
            // used. That one was chosen because every denser material carries
            // its own grey plate, and a plate made the bar feel like an object
            // — which was the problem when the goal was a lens. Frosted WANTS
            // that plate: it is what makes the blur read as a material rather
            // than as a smudge of the wallpaper.
            blurType={t.isDark ? 'thinMaterialDark' : 'thinMaterialLight'}
            blurAmount={20}
            // Shown when the OS setting Reduce Transparency is on, where no
            // blur is drawn at all — the opaque panel is the honest fallback,
            // and it is the same colour Android gets for the same reason.
            reducedTransparencyFallbackColor={t.barSolid}
          />
        ) : null}
        {/* What the icons actually sit on. A blur defocuses contrast, it does
            not remove it — without this, an 11pt label crossing a bright photo
            is still hard to read. */}
        <View
          style={[
            StyleSheet.absoluteFill,
            {backgroundColor: BLURS ? t.barScrim : t.barSolid},
          ]}
          pointerEvents="none"
        />
        <Indicator
          slotWidth={slotWidth}
          focusedIndex={state.index}
          fill={t.barIndicator}
        />
      </View>

      <View style={styles.row} pointerEvents="box-none">
        {state.routes.map((route, index) => {
          const {options} = descriptors[route.key];
          const focused = state.index === index;
          const label = options.title ?? route.name;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };
          const onLongPress = () =>
            navigation.emit({type: 'tabLongPress', target: route.key});

          const tint = focused ? t.accent : t.textSubtle;
          return (
            <TabItem
              key={route.key}
              focused={focused}
              tint={tint}
              label={label}
              icon={renderIcon(route.name, tint, 24, focused)}
              onPress={onPress}
              onLongPress={onLongPress}
              a11yLabel={options.tabBarAccessibilityLabel ?? label}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    // A CONTACT shadow, not an ambient one. The glass build used a wide, faint
    // 12/0.16/24 halo because glass hovers; a frosted panel rests on the
    // content, and a shorter, tighter shadow is what says so. Too wide and the
    // bar floats free of the page like a sticker.
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 10,
  },
  panel: {
    // EXPLICIT height, not StyleSheet.absoluteFill. With `top: 0` + `bottom: 0`
    // this view collapsed to nothing — only its border drew, so the pill was
    // invisible while the items (a sibling that DID size correctly) sat in
    // exactly the right place, which made it look like a styling problem for a
    // long time. It is the one layer carrying `overflow: 'hidden'`; giving it a
    // height of its own makes the size deterministic instead of inherited.
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    // Clips the blur and the indicator to the pill's curve.
    overflow: 'hidden',
  },
  indicator: {
    position: 'absolute',
    top: (TAB_BAR_HEIGHT - INDICATOR_HEIGHT) / 2,
    left: 0,
    height: INDICATOR_HEIGHT,
    borderRadius: INDICATOR_RADIUS,
  },
  row: {
    // Sized explicitly for the same reason as `panel` above — the two layers
    // must agree on the pill's box, and inheriting it proved unreliable.
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  labelOn: {fontWeight: '700'},
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
    // Nudged so icon+label read as one unit rather than two stacked rows.
    marginTop: Platform.OS === 'ios' ? 0 : -1,
  },
});
