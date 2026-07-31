import React, {useCallback, useState} from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {type} from '../../theme/typography';
import {
  setExposureCompensation,
  setFocusMode,
  setWhiteBalance,
} from './StreamingBridge';

// Camera Pro — the manual-control strip (PRISM's EV/AF/WB row, adapted).
//
// Chips rather than sliders on purpose: there is no slider primitive in the
// dependency set, and court-side operators adjust exposure in coarse steps
// anyway. Every control is best-effort native-side; the strip renders only
// the controls the current camera reports it supports (`caps`).
//
// Used on the two unthemed dark screens (GoLive viewfinder, live console), so
// the colours are the shared house dark palette by hand, like its hosts.
// Remount with a fresh `key` when the camera flips — flipping resets the
// device's own exposure/focus/WB, and the UI must agree.

const EV_STOPS = [
  {label: '-1', value: -1},
  {label: '-½', value: -0.5},
  {label: '0', value: 0},
  {label: '+½', value: 0.5},
  {label: '+1', value: 1},
];

const WB_MODES = [
  {id: 'auto', label: 'AWB'},
  {id: 'tungsten', label: '3200K'},
  {id: 'fluorescent', label: '4200K'},
  {id: 'daylight', label: '5500K'},
  {id: 'cloudy', label: '6500K'},
];

export default function CameraProStrip({caps, compact = false}) {
  const [ev, setEv] = useState(0);
  const [focus, setFocus] = useState('auto');
  const [wb, setWb] = useState('auto');

  const pickEv = useCallback(value => {
    setEv(value);
    setExposureCompensation(value);
  }, []);

  const toggleFocus = useCallback(() => {
    setFocus(f => {
      const next = f === 'auto' ? 'locked' : 'auto';
      setFocusMode(next);
      return next;
    });
  }, []);

  const pickWb = useCallback(id => {
    setWb(id);
    setWhiteBalance(id);
  }, []);

  const showExposure = caps?.supportsExposure !== false;
  const showFocus = caps?.supportsFocusLock !== false;
  const showWb = !!caps?.supportsWhiteBalance;
  if (!showExposure && !showFocus && !showWb) return null;

  return (
    <View style={[styles.root, compact && styles.rootCompact]}>
      {showExposure ? (
        <View style={styles.row}>
          <Text style={styles.rowLabel}>EV</Text>
          <View style={styles.chips}>
            {EV_STOPS.map(s => (
              <ProChip
                key={s.label}
                label={s.label}
                on={ev === s.value}
                onPress={() => pickEv(s.value)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.row}>
        {showFocus ? (
          <>
            <Text style={styles.rowLabel}>FOCUS</Text>
            <ProChip
              label={focus === 'auto' ? 'AF' : 'AF·L'}
              on={focus === 'locked'}
              onPress={toggleFocus}
              accessibilityLabel={
                focus === 'auto' ? 'Lock focus' : 'Return to autofocus'
              }
            />
          </>
        ) : null}
        {showWb ? (
          <>
            <Text style={[styles.rowLabel, showFocus && styles.rowLabelGap]}>WB</Text>
            <View style={styles.chips}>
              {WB_MODES.map(m => (
                <ProChip
                  key={m.id}
                  label={m.label}
                  on={wb === m.id}
                  onPress={() => pickWb(m.id)}
                />
              ))}
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

function ProChip({label, on, onPress, accessibilityLabel}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityState={{selected: on}}
      accessibilityLabel={accessibilityLabel || label}
      style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root: {gap: 8},
  rootCompact: {gap: 6},
  row: {flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap'},
  rowLabel: {...type.status, color: '#8A97A5', width: 44},
  rowLabelGap: {marginLeft: 4},
  chips: {flexDirection: 'row', gap: 6, flexWrap: 'wrap', flexShrink: 1},
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  chipOn: {backgroundColor: '#1C7ED6', borderColor: '#4DABF7'},
  chipText: {...type.caption, color: '#C5CFD9', fontWeight: '600'},
  chipTextOn: {color: '#FFFFFF'},
});
