import React from 'react';
import {TouchableOpacity, Text, StyleSheet, View} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Selectable chip — Settings/Editor use these everywhere for resolution,
// bitrate, sets-to-win, platform, etc.
//
//   <Chip label="720p" active={resolution==='720p'} onPress={...} />
//
// Pass `activeColor` to override the default info-blue active state (used
// by platform chips, which want the platform's brand colour when selected).
export function Chip({label, active, onPress, activeColor, disabled, style}) {
  const {palette: t} = useTheme();
  const accent = activeColor ?? t.accent;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityState={{selected: !!active, disabled: !!disabled}}
      style={[
        styles.chip,
        {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
        active && {
          backgroundColor: accent,
          borderColor: accent,
          shadowColor: accent,
          ...styles.activeGlow,
        },
        disabled && styles.disabled,
        style,
      ]}>
      <Text
        style={[
          styles.text,
          {color: t.textMuted, fontFamily: t.fontFamily},
          active && styles.textActive,
        ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// Horizontal wrapping container for a row of chips.
export function ChipRow({children, style}) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  activeGlow: {
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 3},
    elevation: 3,
  },
  text: {fontSize: 14, fontWeight: '600'},
  textActive: {color: '#fff', fontWeight: '700'},
  disabled: {opacity: 0.5},
});
