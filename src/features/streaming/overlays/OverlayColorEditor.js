import React, {useMemo, useState} from 'react';
import {View, Text, TouchableOpacity} from 'react-native';
import {useTheme} from '../../../theme/ThemeContext';
import {Button, SectionLabel} from '../../../components/ui';
import ColorPickerSheet from '../../../components/ui/ColorPickerSheet';
import {
  groupedColorSlots,
  normalizeColor,
  resolveOverlayColors,
} from '../../../components/overlays/overlayColors';
import styles from './OverlayColorEditor.styles';

/**
 * Per-overlay colour editor — the mobile counterpart of the web's customize
 * modal colour section (app/[scoreboardId]/stream/customize-overlay-modal.tsx).
 *
 * Slots arrive already grouped and already filtered for the current sport, so
 * an overlay only ever offers the colours that actually paint something in the
 * game being scored. Editing writes ONLY the changed slot, so an overlay that
 * has never been recoloured keeps tracking the catalog's defaults.
 */
export default function OverlayColorEditor({item, instance, sport, onChange, onReset}) {
  const {palette: t} = useTheme();
  const [editing, setEditing] = useState(null); // {key, label, value}

  const colors = useMemo(() => resolveOverlayColors(item, instance), [item, instance]);
  const groups = useMemo(
    () => groupedColorSlots(item, colors, sport),
    [item, colors, sport],
  );

  if (!groups.length) return null;

  // Only offer Reset when something is actually overridden — a dead button on
  // an untouched overlay reads as broken.
  const dirty = Object.keys(instance?.customColors || {}).length > 0;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <SectionLabel tone="sub">Colours</SectionLabel>
        {dirty ? (
          <Button variant="ghost" size="sm" label="Reset" onPress={onReset} />
        ) : null}
      </View>

      {groups.map(group => (
        <View key={group.groupLabel} style={styles.group}>
          <Text style={[styles.groupLabel, {color: t.textSubtle}]}>{group.groupLabel}</Text>
          <View style={styles.slots}>
            {group.items.map(slot => {
              const hex = normalizeColor(slot.value);
              const transparent = hex === 'transparent';
              return (
                <TouchableOpacity
                  key={slot.key}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`${slot.fullLabel} colour`}
                  onPress={() => setEditing({key: slot.key, label: slot.fullLabel, value: hex})}
                  style={[styles.slot, {borderColor: t.hairline, backgroundColor: t.surfaceMuted}]}>
                  <View
                    style={[
                      styles.swatch,
                      {borderColor: t.hairline},
                      transparent
                        ? {backgroundColor: t.surface}
                        : {backgroundColor: slot.value},
                    ]}>
                    {transparent ? (
                      <Text style={[styles.swatchNone, {color: t.textFaint}]}>∅</Text>
                    ) : null}
                  </View>
                  <Text style={[styles.slotLabel, {color: t.textMuted}]} numberOfLines={1}>
                    {slot.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}

      <ColorPickerSheet
        visible={!!editing}
        initialColor={
          editing && editing.value !== 'transparent' ? editing.value : '#FFFFFF'
        }
        onClose={() => setEditing(null)}
        onConfirm={hex => {
          onChange({[editing.key]: hex});
          setEditing(null);
        }}
      />
    </View>
  );
}
