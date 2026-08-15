import React, {useRef} from 'react';
import {Pressable, Animated, Text, ActivityIndicator, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import {type} from '../../theme/typography';

// Variants:
//   primary  — solid accent; used for the main CTA on a screen.
//   secondary — surface with border; used for non-primary actions.
//   ghost    — transparent; used for inline/tertiary actions and links.
//   danger   — surface with red text/border; used for destructive secondaries.
//   solid    — solid accent variant w/ custom color (e.g. Google sign-in).
// Sizes:
//   sm | md (default) | lg
//
// Shape note: these are soft rectangles, not capsules. Every button in the app
// used to be borderRadius 999 at every size, which — combined with circular
// icon buttons and pill badges — left the UI with no shape language at all:
// when everything is maximally round, roundness stops meaning anything. The
// capsule is now reserved for status badges, where "pill" reads as a state.
// The accent-tinted drop glow that used to sit under every filled button is
// gone for the same reason; depth comes from the surface ramp instead.
export default function Button({
  variant = 'primary',
  size = 'md',
  onPress,
  disabled,
  loading,
  label,
  children,
  color,        // overrides accent for `solid` variant
  textColor,    // overrides text colour
  style,
  accessibilityLabel,
}) {
  const {palette: t} = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const content = children ?? label;
  const isDisabled = disabled || loading;

  const sizeStyle = SIZES[size] || SIZES.md;
  const variantStyle = resolveVariant(variant, t, color);

  const press = to =>
    Animated.spring(scale, {
      toValue: to,
      useNativeDriver: true,
      speed: 40,
      bounciness: 0,
    }).start();

  return (
    <Animated.View style={[{transform: [{scale}]}, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => press(0.98)}
        onPressOut={() => press(1)}
        disabled={isDisabled}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
        style={[
          styles.base,
          sizeStyle.btn,
          variantStyle.btn,
          isDisabled && styles.disabled,
        ]}>
        {loading ? (
          <ActivityIndicator color={textColor || variantStyle.text.color} />
        ) : typeof content === 'string' ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[sizeStyle.text, variantStyle.text, textColor && {color: textColor}]}>
            {content}
          </Text>
        ) : (
          content
        )}
      </Pressable>
    </Animated.View>
  );
}

function resolveVariant(variant, t, color) {
  switch (variant) {
    case 'secondary':
      return {
        btn: {backgroundColor: t.surfaceAlt, borderColor: t.border, borderWidth: 1},
        text: {color: t.text},
      };
    case 'ghost':
      return {
        btn: {backgroundColor: 'transparent'},
        text: {color: t.textMuted},
      };
    case 'danger':
      return {
        btn: {backgroundColor: t.surfaceAlt, borderColor: t.border, borderWidth: 1},
        text: {color: t.danger},
      };
    case 'solid':
      return {
        btn: {backgroundColor: color || t.accent},
        text: {color: '#fff', fontWeight: '700'},
      };
    case 'primary':
    default:
      return {
        btn: {backgroundColor: t.accent},
        text: {color: t.accentOn, fontWeight: '700'},
      };
  }
}

// Soft rectangles. The radius grows a little with the button so a large CTA
// doesn't look tighter-cornered than a small one at the same value.
const SIZES = {
  sm: {
    btn: {paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10},
    text: type.buttonSm,
  },
  md: {
    btn: {paddingHorizontal: 20, paddingVertical: 16, borderRadius: 12},
    text: type.button,
  },
  lg: {
    btn: {paddingHorizontal: 26, paddingVertical: 19, borderRadius: 14},
    text: type.buttonLg,
  },
};

const styles = StyleSheet.create({
  base: {alignItems: 'center', justifyContent: 'center'},
  disabled: {opacity: 0.5},
});
