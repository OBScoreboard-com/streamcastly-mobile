import React from 'react';
import {TouchableOpacity, Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Icon button used in screen headers (TemplatesScreen action row).
// `icon` is a node — pass a glyph from `components/ui/icons` (lucide), e.g.
// `icon={<SettingsIcon color={t.text} />}`. A plain string is still rendered
// as text for the rare label-only case.
//
// A rounded square, not a circle, and it sits flat on the page rather than
// floating: header controls are chrome. Circles are kept for things that are
// actually round — avatars, crests, status dots.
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
          borderRadius: Math.round(size * 0.3),
          backgroundColor: t.surfaceMuted,
          borderColor: t.border,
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
  },
  glyph: {fontSize: 18, fontWeight: '400'},
});
