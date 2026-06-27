import React from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import {ChevronRightIcon} from './icons';

// PRISM-style settings/list row: circular icon + stacked label/value + a
// trailing slot (chevron by default). Used by the Stream Quality list, the
// destinations manager, and anywhere a tappable "label → value" row repeats.
//
// Props:
//   icon      a rendered icon node (e.g. <ResolutionIcon color={t.accent} />)
//   label     small uppercase-ish caption above the value
//   value     the current value (string or node); omit for label-only rows
//   onPress   makes the row tappable + shows the default chevron
//   right     custom trailing slot; overrides the default chevron (pass null
//             to render nothing)
//   disabled  dims + disables press
export default function ListRow({icon, label, value, onPress, right, disabled, style}) {
  const {palette: t} = useTheme();
  const trailing =
    right !== undefined ? right : onPress ? <ChevronRightIcon size={20} color={t.textSubtle} /> : null;

  return (
    <TouchableOpacity
      activeOpacity={onPress ? 0.7 : 1}
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={[styles.row, disabled && styles.disabled, style]}>
      {icon != null ? (
        <View style={[styles.iconWrap, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
          {icon}
        </View>
      ) : null}
      <View style={styles.textWrap}>
        {label != null ? (
          <Text style={[styles.label, {color: t.textSubtle, fontFamily: t.fontFamily}]} numberOfLines={1}>
            {label}
          </Text>
        ) : null}
        {typeof value === 'string' || typeof value === 'number' ? (
          <Text style={[styles.value, {color: t.text, fontFamily: t.fontFamily}]} numberOfLines={1}>
            {value}
          </Text>
        ) : (
          value ?? null
        )}
      </View>
      {trailing}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 14},
  disabled: {opacity: 0.45},
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {flex: 1},
  label: {fontSize: 12, fontWeight: '600', letterSpacing: 0.2},
  value: {fontSize: 15, fontWeight: '700', marginTop: 2, letterSpacing: -0.2},
});
