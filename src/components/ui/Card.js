import React from 'react';
import {View, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Surface container used for grouped content (Settings sections, list rows).
// Apply screen-level margins/padding around it — Card only owns its own
// background, border, and inner padding.
export default function Card({children, padded = true, style}) {
  const {palette: t} = useTheme();
  return (
    <View
      style={[
        styles.card,
        {backgroundColor: t.surface, borderColor: t.border},
        padded && styles.padded,
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {borderRadius: 12, borderWidth: 1},
  padded: {padding: 16},
});
