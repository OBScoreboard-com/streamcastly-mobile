import React from 'react';
import {View, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Surface container used for grouped content (Settings sections, list rows).
// Apply screen-level margins/padding around it — Card only owns its own
// background, border, and inner padding.
//
// `level` is a real elevation, not decoration. Every card used to carry the
// same heavy shadow, which flattened the hierarchy it was supposed to create:
// if a settings row and a modal sit at the same depth, depth says nothing.
//
//   0 — flush with the page. Nested cards, rows inside a card.
//   1 — the default. Sits on the page; border does most of the work.
//   2 — genuinely lifted. Reserved for the one thing that matters on a
//       screen (the live stream, a sheet) — use it sparingly or it stops
//       reading as "lifted".
//
// `flat` is kept as an alias for level 0.
export default function Card({children, padded = true, flat = false, level = 1, style}) {
  const {palette: t} = useTheme();
  const depth = flat ? 0 : level;
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: depth === 0 ? t.surface : t.elevated,
          borderColor: depth === 0 ? t.border : t.hairline,
          shadowColor: t.shadow,
        },
        ELEVATION[depth],
        padded && styles.padded,
        style,
      ]}>
      {children}
    </View>
  );
}

const ELEVATION = [
  null,
  {shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: {width: 0, height: 2}, elevation: 2},
  {shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: {width: 0, height: 10}, elevation: 8},
];

const styles = StyleSheet.create({
  card: {borderRadius: 12, borderWidth: 1},
  padded: {padding: 16},
});
