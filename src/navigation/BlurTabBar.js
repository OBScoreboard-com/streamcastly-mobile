import React, {useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {BlurView} from '@react-native-community/blur';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import {useTheme} from '../theme/ThemeContext';
import {type} from '../theme/typography';
import {TAB_BAR_HEIGHT, DEST_STRIP_HEIGHT} from './tabBarLayout';
import {useTabBarDest} from './TabBarDestContext';
import {PLATFORMS} from '../features/streaming/platforms';
import {DEST_TILES} from '../features/streaming/platformIcons';

/**
 * Docked FROSTED tab bar — icon-only, flush to the bottom edge.
 *
 * Written as a CUSTOM tabBar rather than styled through `tabBarStyle`, because
 * the navigator composes its own height and safe-area padding on top of
 * whatever you pass it. Owning the view means the numbers here are the numbers
 * on screen: the blur runs under the home indicator, the icons sit in a
 * compact row above it, and content scrolls underneath.
 *
 * On the Camera tab, when nothing is connected yet, the bar GROWS UPWARD and
 * the destination logos live in that extra band — same frost, one surface,
 * no second panel stacked on top of it.
 *
 * ── THE DESIGN ──────────────────────────────────────────────────────────────
 *
 *   THE BLUR IS THE MATERIAL. Nothing on top of it pretends to be lit.
 *
 * Four layers, each with a job no other layer can do:
 *
 *   1. the BLUR — a real backdrop blur (UIVisualEffectView, via
 *      @react-native-community/blur). Content behind is genuinely defocused and
 *      shifts as a list scrolls under it. This is the whole effect;
 *   2. one SCRIM over it (`barScrim`), which is what the icons actually sit
 *      on. A blur alone is not a legibility guarantee — it defocuses contrast,
 *      it does not remove it;
 *   3. one EDGE (`barEdge`), a quiet hairline across the top so the panel has
 *      a boundary against a busy photo. Sides and bottom meet the screen, so
 *      they carry no stroke;
 *   4. the INDICATOR — a flat chip that springs between slots. Motion is kept
 *      because it is genuinely useful (the eye follows the move and knows where
 *      selection went). Flat fill only: no border, no rim, no gradient.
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

// One spring for the whole bar. Slightly firmer than a "wet" tuning: a flat
// chip that wobbles just looks loose. This settles with the barest overshoot.
const FLOW_SPRING = {damping: 20, stiffness: 260, mass: 0.7};

const INDICATOR_INSET = 8;
const INDICATOR_HEIGHT = 36;
// A soft rectangle, not a capsule. House rule (CLAUDE.md → Shape and depth):
// `borderRadius: 999` is reserved for things where "pill" carries meaning —
// badges, dots, crests. A selection chip is not one of them.
const INDICATOR_RADIUS = 12;
// Same top corners as the Go Live frost panel and the app's sheets. Animated
// on with the dest strip so Dashboard / Settings stay flush to the screen.
const DEST_STRIP_RADIUS = 20;

/**
 * The sliding selection chip. Lives INSIDE the panel so overflow clips it at
 * the extremes. Position is driven off the measured panel width — never a
 * hardcoded slot width — so rotation and tablet widths stay correct.
 *
 * Pinned to the ICON ROW, not the top of the panel: the Camera dest strip
 * grows the panel upward, and a chip that followed the top would sit in the
 * logos.
 */
function Indicator({slotWidth, focusedIndex, fill, bottom}) {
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
        {
          width: slotWidth - INDICATOR_INSET * 2,
          backgroundColor: fill,
          bottom,
        },
        style,
      ]}
    />
  );
}

/** One tab. Focus lifts the icon a hair on the same spring as the indicator, so
 * glyph and chip arrive together rather than as two separate events. */
function TabItem({focused, tint, icon, onPress, onLongPress, a11yLabel}) {
  const focus = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    focus.value = withSpring(focused ? 1 : 0, FLOW_SPRING);
  }, [focused, focus]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      {translateY: -1 * focus.value},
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
    </TouchableOpacity>
  );
}

function DestStrip({connectingId, onPick, labelColor, edge}) {
  const locked = !!connectingId;
  return (
    <View style={styles.destStrip}>
      <Text style={[styles.destLabel, {color: labelColor}]}>
        Where are you streaming
      </Text>
      <View style={styles.destRow}>
        {PLATFORMS.map(p => {
          const tile = DEST_TILES[p.id];
          const Mark = tile.Mark;
          const busy = connectingId === p.id;
          const dimmed = locked && !busy;
          return (
            <TouchableOpacity
              key={p.id}
              onPress={() => onPick(p)}
              disabled={locked}
              activeOpacity={0.75}
              hitSlop={{top: 6, bottom: 6}}
              accessibilityRole="button"
              accessibilityLabel={`Connect ${tile.label}`}
              accessibilityState={{busy, disabled: locked}}
              style={[styles.destTile, dimmed && styles.destTileDim]}>
              <View style={styles.destLogo}>
                {busy ? (
                  <ActivityIndicator size="small" color={tile.color} />
                ) : (
                  <Mark size={22} color={tile.color} />
                )}
              </View>
              <Text style={[styles.destName, {color: labelColor}]} numberOfLines={1}>
                {tile.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={[styles.destRule, {backgroundColor: edge}]} />
    </View>
  );
}

export default function BlurTabBar({state, descriptors, navigation, renderIcon}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const dest = useTabBarDest();

  const routeCount = state.routes.length;
  const slotWidth = routeCount ? barWidth / routeCount : 0;
  const onCamera = state.routes[state.index]?.name === 'GoLive';
  const destOpen = onCamera && dest.visible;

  const extra = useSharedValue(0);
  useEffect(() => {
    extra.value = withSpring(destOpen ? DEST_STRIP_HEIGHT : 0, FLOW_SPRING);
  }, [destOpen, extra]);

  const dockStyle = useAnimatedStyle(() => {
    const radius = interpolate(
      extra.value,
      [0, DEST_STRIP_HEIGHT * 0.45],
      [0, DEST_STRIP_RADIUS],
      Extrapolation.CLAMP,
    );
    return {
      height: TAB_BAR_HEIGHT + insets.bottom + extra.value,
      borderTopLeftRadius: radius,
      borderTopRightRadius: radius,
    };
  });
  const stripStyle = useAnimatedStyle(() => {
    const h = extra.value;
    return {
      height: h < 0 ? 0 : h,
      opacity: interpolate(h, [0, DEST_STRIP_HEIGHT * 0.55, DEST_STRIP_HEIGHT], [0, 0.85, 1], Extrapolation.CLAMP),
    };
  });

  const iconBottom = insets.bottom;
  const indicatorBottom = insets.bottom + (TAB_BAR_HEIGHT - INDICATOR_HEIGHT) / 2;

  return (
    <Animated.View
      onLayout={e => setBarWidth(e.nativeEvent.layout.width)}
      style={[styles.dock, dockStyle]}
      pointerEvents="box-none">
      {/* Layer order is explicit — every layer is a sibling drawn in sequence.
          Relying on `backgroundColor` for the scrim would paint it BELOW the
          blur (a View's background sits under its children), which is the
          opposite of what a scrim is for. */}
      <Animated.View style={[styles.panel, dockStyle, {borderColor: t.barEdge}]}>
        {BLURS ? (
          <BlurView
            style={StyleSheet.absoluteFill}
            // thinMaterial, one step denser than ultraThin. Frosted WANTS that
            // plate: it is what makes the blur read as a material rather than
            // as a smudge of the wallpaper.
            blurType={t.isDark ? 'thinMaterialDark' : 'thinMaterialLight'}
            blurAmount={20}
            // Shown when the OS setting Reduce Transparency is on, where no
            // blur is drawn at all — the opaque panel is the honest fallback,
            // and it is the same colour Android gets for the same reason.
            reducedTransparencyFallbackColor={t.barSolid}
          />
        ) : null}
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
          bottom={indicatorBottom}
        />
      </Animated.View>

      <Animated.View
        pointerEvents={destOpen ? 'auto' : 'none'}
        style={[styles.destWrap, stripStyle]}>
        <DestStrip
          connectingId={dest.connectingId}
          onPick={dest.pick}
          labelColor={t.textSubtle}
          edge={t.barEdge}
        />
      </Animated.View>

      <View style={[styles.row, {bottom: iconBottom}]} pointerEvents="box-none">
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
              icon={renderIcon(route.name, tint, 22, focused)}
              onPress={onPress}
              onLongPress={onLongPress}
              a11yLabel={options.tabBarAccessibilityLabel ?? label}
            />
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  panel: {
    // Animated height, not StyleSheet.absoluteFill. With `top: 0` + `bottom: 0`
    // this view collapsed to nothing — only its border drew, so the bar was
    // invisible while the items (a sibling that DID size correctly) sat in
    // exactly the right place. The height is the same spring as the dock, so
    // the frost grows with the dest strip rather than filling a hole after it.
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  indicator: {
    position: 'absolute',
    left: 0,
    height: INDICATOR_HEIGHT,
    borderRadius: INDICATOR_RADIUS,
  },
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  destWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  destStrip: {
    height: DEST_STRIP_HEIGHT,
    paddingTop: 8,
    paddingHorizontal: 10,
    justifyContent: 'flex-end',
  },
  destLabel: {
    ...type.caption,
    textAlign: 'center',
    marginBottom: 6,
  },
  destRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 4,
    paddingBottom: 6,
  },
  destTile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  destLogo: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destName: {
    ...type.caption,
    textAlign: 'center',
  },
  destTileDim: {opacity: 0.4},
  destRule: {
    height: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
});
