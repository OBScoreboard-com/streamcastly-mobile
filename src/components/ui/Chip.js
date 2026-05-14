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
  const accent = activeColor ?? t.info;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{selected: !!active, disabled: !!disabled}}
      style={[
        styles.chip,
        {backgroundColor: t.surfaceMuted, borderColor: t.border},
        active && {backgroundColor: accent, borderColor: accent},
        disabled && styles.disabled,
        style,
      ]}>
      <Text
        style={[
          styles.text,
          {color: t.textMuted},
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
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
  },
  text: {fontSize: 13, fontWeight: '600'},
  textActive: {color: '#fff'},
  disabled: {opacity: 0.5},
});
