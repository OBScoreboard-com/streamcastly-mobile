import React, {useState} from 'react';
import {TextInput, View, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Themed text input. Same API as RN's TextInput, plus a palette-aware
// placeholder. Wrap with <SectionLabel/> + <SectionLabel tone="sub" /> for
// labelled fields.
//
// Optional decoration props:
//   leftIcon  — node rendered inside the field, before the input (e.g. an SVG glyph)
//   rightSlot — node rendered inside the field, after the input (e.g. a show/hide toggle)
// When either is set, the field grows a flex row with consistent padding;
// callers should NOT also pass paddingHorizontal in `style`.
export default function TextField({
  style,
  placeholderTextColor,
  leftIcon,
  rightSlot,
  onFocus,
  onBlur,
  ...rest
}) {
  const {palette: t} = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = focused ? t.accent : t.border;

  if (leftIcon || rightSlot) {
    return (
      <View
        style={[
          styles.wrap,
          {backgroundColor: t.inputBg, borderColor},
          style,
        ]}>
        {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
        <TextInput
          placeholderTextColor={placeholderTextColor ?? t.placeholder}
          style={[styles.wrappedInput, {color: t.text, fontFamily: t.fontFamily}]}
          onFocus={e => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
      </View>
    );
  }

  return (
    <TextInput
      placeholderTextColor={placeholderTextColor ?? t.placeholder}
      style={[
        styles.input,
        {backgroundColor: t.inputBg, borderColor, color: t.text, fontFamily: t.fontFamily},
        style,
      ]}
      onFocus={e => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={e => {
        setFocused(false);
        onBlur?.(e);
      }}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
  },
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  leftIcon: {marginRight: 10},
  rightSlot: {marginLeft: 8},
  wrappedInput: {
    flex: 1,
    paddingVertical: 15,
    fontSize: 15,
  },
});
