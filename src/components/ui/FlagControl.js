import React from 'react';
import {View, Text, Image, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import {FONT_FAMILY} from '../../theme/fonts';
import Button from './Button';

// A team flag can be a Media Library image URL ('flag' category) or a legacy
// emoji string — mirror FlagMark's isImageFlag so previews match the boards.
function isImageFlag(flag) {
  return typeof flag === 'string' && /^https?:\/\//.test(flag);
}

/**
 * FlagControl — a small flag preview + Choose/Replace/Remove buttons, used
 * wherever a team flag is set (Template Editor, Stream Detail hub, live screen).
 * Pairs with a MediaPickerSheet (category 'flag'): `onChoose` opens it, `onClear`
 * clears the value. Self-contained styling so it drops into any screen.
 */
export default function FlagControl({flag, onChoose, onClear, compact = false}) {
  const {palette: t} = useTheme();
  const isImage = isImageFlag(flag);
  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <View style={[styles.preview, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
        {isImage ? (
          <Image source={{uri: flag}} style={styles.image} resizeMode="contain" />
        ) : flag ? (
          <Text style={styles.emoji}>{flag}</Text>
        ) : (
          <Text style={[styles.placeholder, {color: t.textFaint}]}>No flag</Text>
        )}
      </View>
      <View style={styles.actions}>
        <Button variant="secondary" size="sm" label={flag ? 'Replace' : 'Choose flag'} onPress={onChoose} />
        {flag ? <Button variant="danger" size="sm" label="Remove" onPress={onClear} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  rowCompact: {gap: 8},
  preview: {
    width: 64,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {width: '100%', height: '100%'},
  emoji: {fontSize: 28},
  placeholder: {fontFamily: FONT_FAMILY, fontSize: 11, fontWeight: '600'},
  actions: {flex: 1, flexDirection: 'row', gap: 8, flexWrap: 'wrap'},
});
