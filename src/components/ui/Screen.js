import React from 'react';
import {View, StyleSheet} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';

// Top-level screen wrapper. Applies the themed background and respects
// landscape safe-area insets so notches/Dynamic Island don't clip content.
// Pass `padded` for screens that want default 16px horizontal padding
// inside the safe area.
export default function Screen({children, padded = false, style}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: t.bg,
          paddingLeft: insets.left + (padded ? 16 : 0),
          paddingRight: insets.right + (padded ? 16 : 0),
        },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
});
