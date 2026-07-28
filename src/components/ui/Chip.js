import React from 'react';
import {TouchableOpacity, Text, StyleSheet, View} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Selectable chip — Settings/Editor use these everywhere for resolution,
// bitrate, sets-to-win, platform, etc.
//
//   <Chip label="720p" active={resolution==='720p'} onPress={...} />
//
// Pass `activeColor` to override the default accent active state (used by
// platform chips, which want the platform's brand colour when selected).
//
// The selected label can't be hardcoded white any more: the house accent is a
// light yellow-green, so white-on-accent is unreadable. Brand overrides are
// dark fills and still take white.
export function Chip({label, active, onPress, activeColor, disabled, style}) {
  const {palette: t} = useTheme();
  const accent = activeColor ?? t.accent;
  const activeText = activeColor ? '#fff' : t.accentOn;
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
        active && {backgroundColor: accent, borderColor: accent},
        disabled && styles.disabled,
        style,
      ]}>
      <Text
        style={[
          styles.text,
          {color: t.textMuted, fontFamily: t.fontFamily},
          active && [styles.textActive, {color: activeText}],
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
  text: {fontSize: 14, fontWeight: '500'},
  textActive: {fontWeight: '600'},
  disabled: {opacity: 0.5},
});
