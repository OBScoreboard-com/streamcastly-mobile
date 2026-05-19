import React from 'react';
import {View, StyleSheet} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';

// Top-level screen wrapper. Applies the themed background and respects
// safe-area insets so notches / Dynamic Island / home indicator don't
// clip content in either portrait or landscape.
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
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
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
