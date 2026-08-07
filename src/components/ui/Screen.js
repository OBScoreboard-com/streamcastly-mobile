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
// Pass `tabBar` for screens hosted inside the bottom-tab navigator. The bar
// FLOATS over the content, so these screens drop the bottom inset entirely and
// run full-bleed to the screen edge — the translucent pill is meant to have
// content passing beneath it.
//
// Reserving the bar's height HERE was wrong: it shortened the screen, leaving a
// band of flat background below the content that read as a separate panel
// behind the bar. The room a list needs at its end belongs on its own
// `contentContainerStyle` — see navigation/useTabBarSpace.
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
