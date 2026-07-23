import React, {useState} from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import {CheckIcon, PaletteIcon} from './icons';
import ColorPickerSheet, {isLightColor} from './ColorPickerSheet';

// Curated team colours + a palette swatch that opens the full custom picker.
// `null` is the first entry and means "no colour" (fall back to the overlay's
// own default). Used by the stream hub and the stream-settings editor.
export const COLOR_SWATCHES = [
  null,
  '#D32F2F', '#1565C0', '#2E7D32', '#F9A825',
  '#6A1B9A', '#00838F', '#E91E63', '#FFFFFF', '#212121',
];

export default function ColorSwatchRow({selected, onSelect}) {
  const {palette: t} = useTheme();
  const [pickerOpen, setPickerOpen] = useState(false);
  // A picker-chosen colour that isn't in the curated set lives on the palette
  // swatch itself, which doubles as the "open picker" button.
  const isCustom = !!selected && !COLOR_SWATCHES.includes(selected);

  return (
    <View style={styles.row}>
      {COLOR_SWATCHES.map((c, i) => {
        const isSelected = selected === c;
        return (
          <TouchableOpacity
            key={i}
            onPress={() => onSelect(c)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{selected: isSelected}}
            style={[
              styles.swatch,
              {borderColor: t.hairline},
              c ? {backgroundColor: c} : [styles.empty, {backgroundColor: t.surfaceMuted}],
              isSelected && {borderColor: t.accent, ...styles.selected},
            ]}>
            {isSelected && c ? (
              <CheckIcon size={14} color={c === '#FFFFFF' ? '#000' : '#fff'} strokeWidth={3} />
            ) : !c ? (
              <Text style={[styles.slash, {color: t.textFaint}]}>∅</Text>
            ) : null}
          </TouchableOpacity>
        );
      })}

      <TouchableOpacity
        onPress={() => setPickerOpen(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Custom colour"
        accessibilityState={{selected: isCustom}}
        style={[
          styles.swatch,
          isCustom
            ? [{backgroundColor: selected, borderColor: t.accent}, styles.selected]
            : [styles.empty, {backgroundColor: t.surfaceMuted, borderColor: t.borderStrong}],
        ]}>
        {isCustom ? (
          <CheckIcon size={14} color={isLightColor(selected) ? '#000' : '#fff'} strokeWidth={3} />
        ) : (
          <PaletteIcon size={15} color={t.textMuted} />
        )}
      </TouchableOpacity>

      <ColorPickerSheet
        visible={pickerOpen}
        initialColor={selected || t.accent}
        onClose={() => setPickerOpen(false)}
        onConfirm={c => {
          onSelect(c);
          setPickerOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  empty: {borderStyle: 'dashed'},
  selected: {borderWidth: 2.5},
  slash: {fontSize: 13, fontWeight: '700'},
});
