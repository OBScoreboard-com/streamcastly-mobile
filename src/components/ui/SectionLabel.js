import React from 'react';
import {Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Small label that precedes a form section.
// `tone='primary'` is the section header; `tone='sub'` is a smaller in-section sub-label.
//
// These are meant to be quiet. They used to be bold caps at 1.5 tracking on
// every group on every screen, which is a look — the wrong one. Weight and
// tracking are both down, and the casing is normalised here rather than at the
// call sites, which pass a mix of "STREAM QUALITY" and "Choose sport".
export default function SectionLabel({children, tone = 'primary', style}) {
  const {palette: t} = useTheme();
  return (
    <Text
      style={[
        tone === 'sub' ? styles.sub : styles.primary,
        {color: t.textFaint, fontFamily: t.fontFamily},
        style,
      ]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  primary: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  sub: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginTop: 12,
    marginBottom: 6,
  },
});
