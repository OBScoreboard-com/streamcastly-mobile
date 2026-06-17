import React from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import {CheckIcon} from '../../components/ui';
import {PlatformGlyph} from './platformIcons';

// Branded grid of streaming destinations — replaces the old chip row. Three
// columns of tiles; the selected tile lights up with an accent ring, glow,
// and a check badge. Brand glyphs are real SVGs (see platformIcons.js).
//
//   <PlatformPicker platforms={PLATFORMS} selectedId={id} onSelect={setId} />

export default function PlatformPicker({platforms, selectedId, onSelect}) {
  const {palette: t} = useTheme();
  return (
    <View style={styles.grid}>
      {platforms.map(p => {
        const active = selectedId === p.id;
        // Selection always reads in the app's accent so it stays visible on the
        // dark tile (some brand colours — e.g. TikTok black — would vanish).
        const ring = t.accent;
        return (
          <TouchableOpacity
            key={p.id}
            activeOpacity={0.8}
            onPress={() => onSelect(p.id)}
            accessibilityRole="button"
            accessibilityState={{selected: active}}
            accessibilityLabel={p.label}
            style={[
              styles.tile,
              {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
              active && {
                borderColor: ring,
                shadowColor: ring,
                ...styles.tileActive,
              },
            ]}>
            {active ? (
              <View style={[styles.check, {backgroundColor: ring}]}>
                <CheckIcon size={11} color="#fff" strokeWidth={3.5} />
              </View>
            ) : null}
            <View style={styles.glyphWrap}>
              <PlatformGlyph id={p.id} size={26} accent={t.accent} />
            </View>
            <Text
              style={[styles.label, {color: active ? t.text : t.textMuted}]}
              numberOfLines={1}>
              {p.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  tile: {
    width: '31%',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 9,
  },
  tileActive: {
    borderWidth: 1.5,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: {width: 0, height: 3},
    elevation: 4,
  },
  glyphWrap: {height: 28, justifyContent: 'center', alignItems: 'center'},
  label: {fontSize: 12, fontWeight: '700', letterSpacing: 0.2},
  check: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
