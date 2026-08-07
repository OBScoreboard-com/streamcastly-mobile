import React, {useEffect, useRef, useState} from 'react';
import {View, Text, TouchableOpacity, StyleSheet, Platform} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg, {Defs, LinearGradient, Stop, Rect} from 'react-native-svg';
import {BlurView} from '@react-native-community/blur';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {useTheme} from '../theme/ThemeContext';
import {TAB_BAR_HEIGHT, TAB_BAR_INSET, TAB_BAR_GAP} from './tabBarLayout';

/**
 * Floating "liquid glass" tab bar.
 *
 * Written as a CUSTOM tabBar rather than styled through `tabBarStyle`, because
 * the navigator composes its own height and safe-area padding on top of
 * whatever you pass it. A detached pill needs exact geometry, and fighting that
 * math is what pushed the pill's bottom corners off the bottom of the screen.
 * Owning the view means the numbers here are the numbers on screen.
 *
 * Built in layers:
 *
 *   1. iOS — a real backdrop blur (UIVisualEffectView, via
 *      @react-native-community/blur). This is what makes it GLASS rather than a
 *      tinted panel: the content behind is genuinely defocused and shifts as
 *      the list scrolls under it.
 *   2. a tint over that blur — `glassTint` where the blur exists (iOS), the
 *      much denser `glassBase` where it doesn't (Android). Over a real blur
 *      the tint must stay LIGHT: the material and the content bleeding
 *      through are what make it glass, and a heavy wash on top reads as a
 *      painted panel (which is exactly how the first pass read);
 *   3. the DROPLET — a smaller glass pill that marks the focused tab and
 *      SPRINGS between slots. This is the "liquid" in liquid glass: selection
 *      reads as the glass itself flowing, not a tint swap. It slides UNDER the
 *      sheen so the same light falls on it as on the panel;
 *   4. the LIGHT MODEL, one Svg: a white sheen concentrated in the top half
 *      (the light a curved pane catches) and a dark density gradient in the
 *      bottom third (the mass a pane has toward its lower edge). The pairing
 *      is what makes it read as lit glass — highlight alone is just a white
 *      wash;
 *   5. a bright hairline along the TOP edge only, which is the rim highlight
 *      that sells "pane of glass" more than the blur itself does;
 *   6. a soft outer border and a wide shadow to lift it off the content.
 *
 * ANDROID keeps layers 2-6 and skips the blur. The library's Android path blurs
 * by snapshotting the view tree every frame, which costs real frames while a
 * list scrolls underneath — and the Streams list is the screen this bar sits
 * on. iOS's UIVisualEffectView is GPU-composited and effectively free, so the
 * split is about cost, not effort. All motion runs through Reanimated on the UI
 * thread, so it is identical on both platforms.
 */

/**
 * Real backdrop blur is iOS-only here — see the note above.
 *
 * Deliberately NOT gated on detecting the native view. `BlurView` is a Fabric
 * codegen component, and `UIManager.hasViewManagerConfig` reads the legacy view
 * registry, so it answers "no" under the New Architecture even when the blur
 * works perfectly — which silently disabled it. The panel's tint is strong
 * enough to stand alone, so a missing blur costs depth, never visibility.
 */
const BLURS = Platform.OS === 'ios';

// One spring family for the whole bar, tuned "wet": critically-damped enough
// not to wobble twice, loose enough that the droplet visibly overshoots a few
// points and settles — that overshoot is what makes it liquid rather than a
// position transition.
const FLOW_SPRING = {damping: 16, stiffness: 220, mass: 0.72};
const PRESS_SPRING = {damping: 18, stiffness: 420, mass: 0.6};

// The droplet's inset from its slot's edges, and its own height inside the
// 62pt pill. Generous on purpose: the lens WRAPS icon+label and nearly fills
// the pill's height (5pt of air top and bottom), the way iOS 26 / Blinkit
// tab lenses do — a small pill around the icon read as a highlight chip, not
// as a lens IN the glass.
const DROPLET_INSET = 4;
const DROPLET_HEIGHT = TAB_BAR_HEIGHT - 10;

/**
 * The sliding selection droplet. Lives INSIDE the glass panel so the pill's
 * rounded corners clip it at the extremes and the sheen washes over it.
 * Position is driven off the measured panel width — never a hardcoded slot
 * width — so rotation and tablet widths stay correct.
 */
function Droplet({slotWidth, focusedIndex, hidden, colors}) {
  const x = useSharedValue(0);
  const opacity = useSharedValue(0);
  // First position after measurement is a JUMP, not a spring — otherwise the
  // droplet visibly flies in from the left corner on mount.
  const placedRef = useRef(false);

  useEffect(() => {
    if (!slotWidth) return;
    const target = focusedIndex * slotWidth + DROPLET_INSET;
    if (!placedRef.current) {
      placedRef.current = true;
      x.value = target;
      opacity.value = hidden ? 0 : 1;
      return;
    }
    // Keep tracking position even while hidden, so leaving the centre tab
    // fades the droplet in at the newly focused slot instead of sliding it
    // across from wherever it last was.
    x.value = withSpring(target, FLOW_SPRING);
    opacity.value = withTiming(hidden ? 0 : 1, {duration: 180});
  }, [slotWidth, focusedIndex, hidden, x, opacity]);

  const style = useAnimatedStyle(() => ({
    transform: [{translateX: x.value}],
    opacity: opacity.value,
  }));

  if (!slotWidth) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.droplet,
        {
          width: slotWidth - DROPLET_INSET * 2,
          backgroundColor: colors.fill,
          borderColor: colors.edge,
        },
        style,
      ]}>
      {/* The droplet's own top rim — a lens catches the same light as the
          pane it sits on, one size down. Without it the droplet reads as a
          flat tint block instead of raised glass. */}
      <View style={[styles.dropletRim, {backgroundColor: colors.rim}]} />
    </Animated.View>
  );
}

/** A regular (non-centre) tab. Focus lifts the icon a hair on the same spring
 * family as the droplet, so glyph and glass arrive together. */
function TabItem({focused, tint, label, icon, onPress, onLongPress, a11yLabel}) {
  const focus = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    focus.value = withSpring(focused ? 1 : 0, FLOW_SPRING);
  }, [focused, focus]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      {translateY: -2.5 * focus.value},
      {scale: 1 + 0.06 * focus.value},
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

export default function LiquidTabBar({state, descriptors, navigation, renderIcon, centreRoute}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);

  const routeCount = state.routes.length;
  const slotWidth = routeCount ? barWidth / routeCount : 0;
  const centreFocused = state.routes[state.index]?.name === centreRoute;

  // Centre-button press: a wet squash instead of an opacity dim. The touchable
  // keeps activeOpacity 1 and the scale carries all the feedback.
  const centrePress = useSharedValue(0);
  const centreStyle = useAnimatedStyle(() => ({
    transform: [
      {scale: 1 - 0.09 * centrePress.value},
      {translateY: 2 * centrePress.value},
    ],
  }));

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
      // The centre action overhangs the top edge, so presses must reach it even
      // though it sits outside the pill's own bounds.
      pointerEvents="box-none">
      {/* ── Glass panel. Clipped to the pill so the sheen follows its curve;
          the row of items is a SIBLING, not a child, so the raised centre
          button is never cut by this overflow. ── */}
      {/* Layer order is explicit — every layer is a sibling drawn in sequence.
          Relying on `backgroundColor` for the tint would paint it BELOW the
          blur (a View's background sits under its children), which is the
          opposite of what a tinted pane of glass does. */}
      <View style={[styles.glass, {borderColor: t.glassEdge}]}>
        {BLURS ? (
          <BlurView
            style={StyleSheet.absoluteFill}
            // ultraThinMaterial — the MOST translucent of UIKit's materials.
            // Every denser step (thin, chrome) carries its own grey plate,
            // and that plate is what made the bar feel hard. ultraThin alone
            // once read as invisible, but the pane no longer leans on the
            // material for structure: the edge, rim and droplet carry the
            // shape now, so the material's only job is to defocus and
            // saturate what scrolls beneath.
            blurType={t.isDark ? 'ultraThinMaterialDark' : 'ultraThinMaterialLight'}
            blurAmount={18}
            // Shown when the OS setting Reduce Transparency is on, where no
            // blur is drawn at all — the opaque tint is the honest fallback.
            reducedTransparencyFallbackColor={t.glassBase}
          />
        ) : null}
        {/* Tint OVER the blur, so the panel keeps the app's colour rather than
            whatever happens to be scrolling behind it — and so it stays legible
            if the blur is absent. Light over a real blur, dense without one. */}
        <View
          style={[
            StyleSheet.absoluteFill,
            {backgroundColor: BLURS ? t.glassTint : t.glassBase},
          ]}
          pointerEvents="none"
        />
        {/* Under the sheen, over the tint — the droplet is glass ON the glass,
            and the shared sheen is what keeps it from reading as a sticker. */}
        <Droplet
          slotWidth={slotWidth}
          focusedIndex={state.index}
          hidden={centreFocused}
          colors={{fill: t.glassActive, edge: t.glassActiveEdge, rim: t.glassRim}}
        />
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            {/* Concentrated in the top third and gone by halfway down — a
                sheen that ran the full height read as a fog over the whole
                panel, not light striking its upper curve. */}
            <LinearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.glassSheen} stopOpacity={t.glassSheenOpacity} />
              <Stop offset="0.3" stopColor={t.glassSheen} stopOpacity={t.glassSheenOpacity * 0.25} />
              <Stop offset="0.52" stopColor={t.glassSheen} stopOpacity="0" />
            </LinearGradient>
            {/* The counterpart: density gathering toward the bottom edge. */}
            <LinearGradient id="depth" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.glassDepth} stopOpacity="0" />
              <Stop offset="1" stopColor={t.glassDepth} stopOpacity={t.glassDepthOpacity} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#sheen)" />
          <Rect x="0" y="62%" width="100%" height="38%" fill="url(#depth)" />
        </Svg>
        {/* The rim: a single bright line on the top edge only. A full border
            would look like a stroke; light catches the upper curve alone. */}
        <View style={[styles.rim, {backgroundColor: t.glassRim}]} pointerEvents="none" />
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

          if (route.name === centreRoute) {
            return (
              <View key={route.key} style={styles.centreSlot} pointerEvents="box-none">
                <TouchableOpacity
                  onPress={onPress}
                  onLongPress={onLongPress}
                  onPressIn={() => {
                    centrePress.value = withSpring(1, PRESS_SPRING);
                  }}
                  onPressOut={() => {
                    centrePress.value = withSpring(0, PRESS_SPRING);
                  }}
                  activeOpacity={1}
                  accessibilityRole="button"
                  accessibilityState={{selected: focused}}
                  accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                  style={styles.centreTouch}>
                  {/* Shadow lives on the OUTER view, clipping on the inner
                      face: an iOS shadow dies on the view that also carries
                      overflow:'hidden', and the gradient needs the clip. */}
                  <Animated.View
                    style={[styles.centreBtn, {shadowColor: t.accentDeep}, centreStyle]}>
                    <View
                      style={[
                        styles.centreFace,
                        // Accent, never danger. Red is this app's "you are
                        // live" signal; a tab that merely opens the viewfinder
                        // must not wear it. Focus deepens the tone instead of
                        // changing hue — the solid colour doubles as the
                        // fallback under the gradient.
                        {
                          backgroundColor: focused ? t.accentDeep : t.accent,
                          borderColor: t.glassEdge,
                        },
                      ]}>
                      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
                        <Defs>
                          {/* Full bright→deep range. bright→accent alone was
                              so narrow the button read as a flat sticker next
                              to the glass around it. */}
                          <LinearGradient id="centreFill" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor={focused ? t.accent : t.accentBright} />
                            <Stop offset="0.5" stopColor={focused ? t.accentDeep : t.accent} />
                            <Stop offset="1" stopColor={t.accentDeep} />
                          </LinearGradient>
                          {/* Same light story as the panel: light above, mass
                              below, so button and bar share a sun. Both run
                              the FULL height as one continuous ramp — the
                              first cut used stacked part-height bands and the
                              band boundaries printed as horizontal seams
                              across the circle. */}
                          <LinearGradient id="centreSheen" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor={t.glassSheen} stopOpacity="0.5" />
                            <Stop offset="0.28" stopColor={t.glassSheen} stopOpacity="0.08" />
                            <Stop offset="0.5" stopColor={t.glassSheen} stopOpacity="0" />
                            <Stop offset="1" stopColor={t.glassSheen} stopOpacity="0" />
                          </LinearGradient>
                          <LinearGradient id="centreDepth" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor={t.glassDepth} stopOpacity="0" />
                            <Stop offset="0.6" stopColor={t.glassDepth} stopOpacity="0" />
                            <Stop offset="1" stopColor={t.glassDepth} stopOpacity="0.24" />
                          </LinearGradient>
                        </Defs>
                        <Rect x="0" y="0" width="100%" height="100%" fill="url(#centreFill)" />
                        <Rect x="0" y="0" width="100%" height="100%" fill="url(#centreSheen)" />
                        <Rect x="0" y="0" width="100%" height="100%" fill="url(#centreDepth)" />
                      </Svg>
                      {renderIcon(route.name, t.accentOn, 26, focused)}
                    </View>
                  </Animated.View>
                </TouchableOpacity>
              </View>
            );
          }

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
    // Floaty, not heavy: the previous 0.3/20 shadow grounded the pill like a
    // slab of slate. Glass hovers — a wider, fainter shadow reads as ambient
    // occlusion rather than weight.
    shadowOffset: {width: 0, height: 12},
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 12,
  },
  glass: {
    // EXPLICIT height, not StyleSheet.absoluteFill. With `top: 0` + `bottom: 0`
    // this view collapsed to nothing — only its top border drew, so the pill
    // was invisible while the items (a sibling that DID size correctly) sat in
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
    // Clips the sheen to the pill's curve. Safe here because the items render
    // as a sibling layer above, so the raised centre button is not affected.
    overflow: 'hidden',
  },
  droplet: {
    position: 'absolute',
    top: (TAB_BAR_HEIGHT - DROPLET_HEIGHT) / 2,
    left: 0,
    height: DROPLET_HEIGHT,
    borderRadius: DROPLET_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  dropletRim: {
    position: 'absolute',
    top: 0,
    left: DROPLET_HEIGHT / 2.2,
    right: DROPLET_HEIGHT / 2.2,
    height: StyleSheet.hairlineWidth,
    opacity: 0.55,
  },
  rim: {
    position: 'absolute',
    top: 0,
    // Inset from the corners: a rim that ran the full width would cut across
    // the curve and read as a seam rather than a highlight.
    left: TAB_BAR_HEIGHT / 2.6,
    right: TAB_BAR_HEIGHT / 2.6,
    // A full point, not a hairline — at a third of a pixel the rim vanished
    // on device and the pane lost its brightest cue. Dropped opacity keeps it
    // a highlight rather than a drawn line.
    height: 1,
    opacity: 0.7,
  },
  row: {
    // Sized explicitly for the same reason as `glass` above — the two layers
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
  // Full height, not bare flex:1 — the slot's only child is absolutely
  // positioned, so without a height the slot collapses to 0 and the row's
  // alignItems:'center' parks that empty box at the row's MIDDLE. `top` then
  // measures from mid-bar and the button dangled BELOW the pill instead of
  // overhanging its top — shipped that way for a while and read as drooping.
  centreSlot: {flex: 1, height: TAB_BAR_HEIGHT},
  centreTouch: {
    position: 'absolute',
    alignSelf: 'center',
    // Overhangs the pill's top by a fifth of its own height and stays clear
    // of the bottom edge — raised, not floating free of the bar.
    top: -12,
    width: 62,
    height: 62,
  },
  centreBtn: {
    flex: 1,
    borderRadius: 999,
    // Wide and faint, not tight and dense: at opacity 0.45 / radius 14 the
    // accent shadow pooled hard against the circle's lower edge and printed
    // as a flat dark chin on the light pill — it looked like a rendering seam,
    // not a shadow. Pushed down and diffused it reads as the glow it is.
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 16,
  },
  centreFace: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
