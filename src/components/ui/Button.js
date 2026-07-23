import React, {useRef} from 'react';
import {Pressable, Animated, Text, ActivityIndicator, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Variants:
//   primary  — solid accent (red); used for the main CTA on a screen.
//   secondary — surface with border; used for non-primary actions.
//   ghost    — transparent; used for inline/tertiary actions and links.
//   danger   — surface with red text/border; used for destructive secondaries.
//   solid    — solid accent variant w/ custom color (e.g. Google sign-in).
// Sizes:
//   sm | md (default) | lg
//
// Filled variants (primary/solid) float on a soft accent-tinted glow and
// dip-scale on press; the whole app inherits that feel through this one file.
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
  const elevated = variant === 'primary' || variant === 'solid';
  const glow = elevated
    ? {
        shadowColor: variant === 'solid' ? color || t.accent : t.accent,
        shadowOpacity: 0.4,
        shadowRadius: 16,
        shadowOffset: {width: 0, height: 8},
        elevation: 8,
      }
    : null;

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
        onPressIn={() => press(0.97)}
        onPressOut={() => press(1)}
        disabled={isDisabled}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
        style={[
          styles.base,
          sizeStyle.btn,
          variantStyle.btn,
          glow,
          isDisabled && styles.disabled,
        ]}>
        {loading ? (
          <ActivityIndicator color={textColor || variantStyle.text.color} />
        ) : typeof content === 'string' ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              sizeStyle.text,
              variantStyle.text,
              {fontFamily: t.fontFamily},
              textColor && {color: textColor},
            ]}>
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
        btn: {backgroundColor: t.surfaceAlt, borderColor: t.borderStrong, borderWidth: 1},
        text: {color: t.text, fontWeight: '700'},
      };
    case 'ghost':
      return {
        btn: {backgroundColor: 'transparent'},
        text: {color: t.textMuted, fontWeight: '600'},
      };
    case 'danger':
      return {
        btn: {backgroundColor: t.surfaceAlt, borderColor: t.borderStrong, borderWidth: 1},
        text: {color: t.danger, fontWeight: '700'},
      };
    case 'solid':
      return {
        btn: {backgroundColor: color || t.accent},
        text: {color: '#fff', fontWeight: '800', letterSpacing: 0.4},
      };
    case 'primary':
    default:
      return {
        // Tighter tracking than before: the labels are larger now, and wide
        // tracking on a long CTA ("SET UP & GO LIVE") pushed it to wrap.
        btn: {backgroundColor: t.accent},
        text: {color: t.accentOn, fontWeight: '800', letterSpacing: 0.6},
      };
  }
}

// Capsule shape across every size (radius 999 = fully rounded pill), with
// generous horizontal padding so short labels still read as capsules.
const SIZES = {
  sm: {
    btn: {paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999},
    text: {fontSize: 14},
  },
  md: {
    btn: {paddingHorizontal: 22, paddingVertical: 13, borderRadius: 999},
    text: {fontSize: 16},
  },
  lg: {
    btn: {paddingHorizontal: 30, paddingVertical: 16, borderRadius: 999},
    text: {fontSize: 17},
  },
};

const styles = StyleSheet.create({
  base: {alignItems: 'center', justifyContent: 'center'},
  disabled: {opacity: 0.5},
});
