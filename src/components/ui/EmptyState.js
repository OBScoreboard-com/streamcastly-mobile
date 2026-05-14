import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Centred title + subtitle + optional actions slot. Used by TemplatesScreen
// and MatchHistoryScreen for the "nothing here yet" states.
export default function EmptyState({title, subtitle, children}) {
  const {palette: t} = useTheme();
  return (
    <View style={styles.center}>
      <Text style={[styles.title, {color: t.text}]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.subtitle, {color: t.textSubtle}]}>{subtitle}</Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  title: {fontSize: 18, fontWeight: '700', marginBottom: 8},
  subtitle: {fontSize: 13, textAlign: 'center', marginBottom: 16, maxWidth: 320},
});
