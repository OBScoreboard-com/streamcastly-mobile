import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Centred empty state: a glowing icon badge + title + subtitle + an optional
// actions slot. Pass `icon` (a node from components/ui/icons) for the badge.
// Used by Templates, Teams, and Match History "nothing here yet" states.
export default function EmptyState({icon, title, subtitle, children}) {
  const {palette: t} = useTheme();
  return (
    <View style={styles.center}>
      {icon ? (
        <View
          style={[
            styles.iconWrap,
            {backgroundColor: t.glowSoft, borderColor: t.hairline, shadowColor: t.accent},
          ]}>
          {icon}
        </View>
      ) : null}
      <Text style={[styles.title, {color: t.text, fontFamily: t.fontFamily}]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.subtitle, {color: t.textMuted, fontFamily: t.fontFamily}]}>{subtitle}</Text>
      ) : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 36,
  },
  iconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: {width: 0, height: 0},
    elevation: 6,
  },
  title: {fontSize: 22, fontWeight: '800', letterSpacing: -0.4, marginBottom: 8, textAlign: 'center'},
  subtitle: {fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 300},
  actions: {marginTop: 28, width: '100%', maxWidth: 340, gap: 10},
});
