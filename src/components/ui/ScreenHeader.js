import React from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Standard screen header: optional back button on the left, centred title,
// optional right slot. Used by Settings, Match History, Template Editor.
//
// For screens that need multiple right-side buttons (Templates) pass them
// as `<View />` into the `right` prop and lay them out yourself.
export default function ScreenHeader({title, subtitle, onBack, right}) {
  const {palette: t} = useTheme();

  return (
    <View style={styles.row}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
          style={styles.side}>
          <Text style={[styles.back, {color: t.textMuted}]}>← Back</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.side} />
      )}

      <View style={styles.center}>
        <Text style={[styles.title, {color: t.text}]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, {color: t.textSubtle}]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={[styles.side, styles.rightSide]}>{right ?? null}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  side: {minWidth: 80},
  rightSide: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8},
  center: {flex: 1, alignItems: 'center'},
  back: {fontSize: 14, fontWeight: '600'},
  title: {fontSize: 18, fontWeight: '700', textAlign: 'center'},
  subtitle: {fontSize: 12, marginTop: 2},
});
