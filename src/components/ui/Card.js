import React from 'react';
import {View, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Surface container used for grouped content (Settings sections, list rows).
// Apply screen-level margins/padding around it — Card only owns its own
// background, border, and inner padding.
//
// Elevated by default: raised surface, hairline border, soft shadow — the
// premium "floating panel" look. Pass `flat` for nested cards or rows where
// stacked shadows would read as heavy.
export default function Card({children, padded = true, flat = false, style}) {
  const {palette: t} = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: flat ? t.surface : t.elevated,
          borderColor: flat ? t.border : t.hairline,
          shadowColor: t.shadow,
        },
        !flat && styles.elevated,
        padded && styles.padded,
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {borderRadius: 14, borderWidth: 1},
  elevated: {
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 4,
  },
  padded: {padding: 16},
});
