import React from 'react';
import {Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

export default function HelperText({children, style}) {
  const {palette: t} = useTheme();
  return <Text style={[styles.text, {color: t.textFaint, fontFamily: t.fontFamily}, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  text: {fontSize: 12, lineHeight: 18, marginBottom: 10},
});
