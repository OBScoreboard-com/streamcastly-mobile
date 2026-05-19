import React from 'react';
import {TouchableOpacity, Text, ActivityIndicator, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Variants:
//   primary  — solid accent (red); used for the main CTA on a screen.
//   secondary — surface with border; used for non-primary actions.
//   ghost    — transparent; used for inline/tertiary actions and links.
//   danger   — surface with red text/border; used for destructive secondaries.
//   solid    — solid accent variant w/ custom color (e.g. Google sign-in).
// Sizes:
//   sm | md (default) | lg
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

  const content = children ?? label;
  const isDisabled = disabled || loading;

  const sizeStyle = SIZES[size] || SIZES.md;
  const variantStyle = resolveVariant(variant, t, color);

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
      style={[
        styles.base,
        sizeStyle.btn,
        variantStyle.btn,
        isDisabled && styles.disabled,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={textColor || variantStyle.text.color} />
      ) : typeof content === 'string' ? (
        <Text
          style={[
            sizeStyle.text,
            variantStyle.text,
            textColor && {color: textColor},
          ]}>
          {content}
        </Text>
      ) : (
        content
      )}
    </TouchableOpacity>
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
        text: {color: '#fff', fontWeight: '800', letterSpacing: 1},
      };
    case 'primary':
    default:
      return {
        btn: {backgroundColor: t.accent},
        text: {color: t.accentOn, fontWeight: '800', letterSpacing: 2},
      };
  }
}

// Radii follow the design-tokens.json scale: sm=8, lg=6. Small buttons stay
// snappy at 6; md/lg use the 8 token to match the web's primary-CTA shape.
const SIZES = {
  sm: {
    btn: {paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6},
    text: {fontSize: 12},
  },
  md: {
    btn: {paddingHorizontal: 18, paddingVertical: 12, borderRadius: 8},
    text: {fontSize: 14},
  },
  lg: {
    btn: {paddingHorizontal: 28, paddingVertical: 14, borderRadius: 8},
    text: {fontSize: 14},
  },
};

const styles = StyleSheet.create({
  base: {alignItems: 'center', justifyContent: 'center'},
  disabled: {opacity: 0.5},
});
