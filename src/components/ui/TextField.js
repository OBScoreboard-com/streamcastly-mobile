import React from 'react';
import {TextInput, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Themed text input — same API as RN's TextInput, plus a palette-aware
// placeholder. Wrap with <SectionLabel/> + <SectionLabel tone="sub" /> for
// labelled fields.
export default function TextField({style, placeholderTextColor, ...rest}) {
  const {palette: t} = useTheme();
  return (
    <TextInput
      placeholderTextColor={placeholderTextColor ?? t.placeholder}
      style={[
        styles.input,
        {backgroundColor: t.inputBg, borderColor: t.border, color: t.text},
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
});
