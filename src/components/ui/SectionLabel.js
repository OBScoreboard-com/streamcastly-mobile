import React from 'react';
import {Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Uppercase tracked label that precedes a form section.
// `tone='primary'` is the section header; `tone='sub'` is a smaller in-section sub-label.
export default function SectionLabel({children, tone = 'primary', style}) {
  const {palette: t} = useTheme();
  return (
    <Text
      style={[
        tone === 'sub' ? styles.sub : styles.primary,
        {color: t.textSubtle, fontFamily: t.fontFamily},
        style,
      ]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  primary: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 10,
  },
  sub: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginTop: 12,
    marginBottom: 6,
  },
});
