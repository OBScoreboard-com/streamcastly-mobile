import React from 'react';
import {TouchableOpacity, Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Round button used in screen headers (TemplatesScreen action row).
// `icon` is a node — pass a glyph from `components/ui/icons` (lucide), e.g.
// `icon={<SettingsIcon color={t.text} />}`. A plain string is still rendered
// as text for the rare label-only case.
export default function IconButton({icon, onPress, accessibilityLabel, size = 40, style}) {
  const {palette: t} = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
      activeOpacity={0.7}
      style={[
        styles.btn,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: t.elevated,
          borderColor: t.hairline,
          shadowColor: t.shadow,
        },
        style,
      ]}>
      {typeof icon === 'string' ? (
        <Text style={[styles.glyph, {color: t.text, fontFamily: t.fontFamily}]}>{icon}</Text>
      ) : (
        icon
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 3},
    elevation: 3,
  },
  glyph: {fontSize: 18, fontWeight: '300'},
});
