import React from 'react';
import {View, StyleSheet} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';
import Backdrop from './Backdrop';

// Top-level screen wrapper. Applies the themed background and respects
// safe-area insets so notches / Dynamic Island / home indicator don't
// clip content in either portrait or landscape.
// Pass `padded` for screens that want default 16px horizontal padding
// inside the safe area.
// Pass `backdrop` to render the premium gradient+glow Backdrop full-bleed
// behind the content (the safe-area padding sits on an inner layer so the
// glow bleeds under the status bar).
// Pass `tabBar` for screens hosted inside the bottom-tab navigator — the tab
// bar already reserves the bottom safe-area, so we drop the bottom inset to
// avoid a double gap above the bar.
export default function Screen({children, padded = false, backdrop = false, tabBar = false, style}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = tabBar ? 0 : insets.bottom;

  const content = (
    <View
      style={[
        styles.content,
        {
          paddingTop: insets.top,
          paddingBottom: bottomInset,
          paddingLeft: insets.left + (padded ? 16 : 0),
          paddingRight: insets.right + (padded ? 16 : 0),
        },
      ]}>
      {children}
    </View>
  );

  return (
    <View style={[styles.root, {backgroundColor: t.bg}, style]}>
      {backdrop ? <Backdrop /> : null}
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  content: {flex: 1},
});
