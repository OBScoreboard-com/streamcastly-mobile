import React from 'react';
import {TouchableOpacity, Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Rounded square button used in screen headers (TemplatesScreen +/⏱/⚙ row).
// `icon` is a string (emoji/glyph) or a node.
export default function IconButton({icon, onPress, accessibilityLabel, size = 40, style}) {
  const {palette: t} = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
      style={[
        styles.btn,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: t.surface,
          borderColor: t.border,
        },
        style,
      ]}>
      {typeof icon === 'string' ? (
        <Text style={[styles.glyph, {color: t.text}]}>{icon}</Text>
      ) : (
        icon
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {borderWidth: 1, alignItems: 'center', justifyContent: 'center'},
  glyph: {fontSize: 18, fontWeight: '300'},
});
