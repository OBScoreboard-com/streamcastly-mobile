import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Modal, View, Text, PanResponder, StyleSheet} from 'react-native';
import Svg, {Defs, LinearGradient, Stop, Rect} from 'react-native-svg';
import {useTheme} from '../../theme/ThemeContext';
import Button from './Button';
import TextField from './TextField';
import FrostedPanel from './FrostedPanel';

// Full custom-colour picker: saturation/value area + hue slider + hex field.
// Pure JS + react-native-svg — no native picker dependency.
//
//   <ColorPickerSheet
//     visible={open}
//     initialColor="#D32F2F"
//     onClose={() => setOpen(false)}
//     onConfirm={hex => apply(hex)}
//   />

const SV_HEIGHT = 190;
const HUE_HEIGHT = 26;
const THUMB = 24;
// Hue rainbow stops (colour math, not themeable chrome).
const HUE_STOPS = ['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000'];

export function hsvToHex({h, s, v}) {
  const f = n => {
    const k = (n + h / 60) % 6;
    const c = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(5)}${f(3)}${f(1)}`.toUpperCase();
}

export function hexToHsv(hex) {
  if (typeof hex !== 'string') return null;
  let m = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(m)) m = m.replace(/./g, ch => ch + ch);
  if (!/^[0-9a-f]{6}$/i.test(m)) return null;
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return {h, s: max ? d / max : 0, v: max};
}

// True when a colour is light enough that dark glyphs read better on it.
export function isLightColor(hex) {
  const hsv = hexToHsv(hex);
  if (!hsv) return false;
  const m = hex.replace(/^#/, '');
  const full = m.length === 3 ? m.replace(/./g, ch => ch + ch) : m;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

const clamp01 = x => Math.max(0, Math.min(1, x));

export default function ColorPickerSheet({
  visible,
  initialColor,
  title = 'Custom colour',
  onClose,
  onConfirm,
}) {
  const {palette: t} = useTheme();
  const [hsv, setHsv] = useState({h: 210, s: 0.8, v: 0.9});
  const [hexText, setHexText] = useState('#1C7ED6');
  const svSize = useRef({w: 1});
  const hueSize = useRef({w: 1});
  const [svW, setSvW] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const parsed = hexToHsv(initialColor) || {h: 210, s: 0.8, v: 0.9};
    setHsv(parsed);
    setHexText(hsvToHex(parsed));
  }, [visible, initialColor]);

  const setFromSv = (x, y) => {
    setHsv(prev => {
      const next = {
        ...prev,
        s: clamp01(x / svSize.current.w),
        v: clamp01(1 - y / SV_HEIGHT),
      };
      setHexText(hsvToHex(next));
      return next;
    });
  };
  const setFromHue = x => {
    setHsv(prev => {
      const next = {...prev, h: clamp01(x / hueSize.current.w) * 359.9};
      setHexText(hsvToHex(next));
      return next;
    });
  };

  const svResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: e => setFromSv(e.nativeEvent.locationX, e.nativeEvent.locationY),
        onPanResponderMove: e => setFromSv(e.nativeEvent.locationX, e.nativeEvent.locationY),
      }),
    [],
  );
  const hueResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: e => setFromHue(e.nativeEvent.locationX),
        onPanResponderMove: e => setFromHue(e.nativeEvent.locationX),
      }),
    [],
  );

  const hueHex = hsvToHex({h: hsv.h, s: 1, v: 1});
  const hex = hsvToHex(hsv);

  const onHexChange = text => {
    let v = text.toUpperCase();
    if (v && !v.startsWith('#')) v = '#' + v;
    v = v.replace(/[^#0-9A-F]/g, '').slice(0, 7);
    setHexText(v);
    const parsed = hexToHsv(v);
    if (parsed) setHsv(parsed);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={[styles.veil, {backgroundColor: t.overlay}]}>
        <FrostedPanel style={[styles.card, {borderColor: t.hairline}]}>
          <Text style={[styles.title, {color: t.text, fontFamily: t.fontFamily}]}>{title}</Text>

          <View
            style={styles.svBox}
            onLayout={e => {
              svSize.current.w = e.nativeEvent.layout.width;
              setSvW(e.nativeEvent.layout.width);
            }}
            {...svResponder.panHandlers}>
            {svW > 0 ? (
              <Svg width={svW} height={SV_HEIGHT} pointerEvents="none">
                <Defs>
                  <LinearGradient id="cp-sat" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
                    <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
                  </LinearGradient>
                  <LinearGradient id="cp-val" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                    <Stop offset="1" stopColor="#000000" stopOpacity="1" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width={svW} height={SV_HEIGHT} fill={hueHex} />
                <Rect x="0" y="0" width={svW} height={SV_HEIGHT} fill="url(#cp-sat)" />
                <Rect x="0" y="0" width={svW} height={SV_HEIGHT} fill="url(#cp-val)" />
              </Svg>
            ) : null}
            <View
              pointerEvents="none"
              style={[
                styles.thumb,
                {
                  backgroundColor: hex,
                  left: hsv.s * svW - THUMB / 2,
                  top: (1 - hsv.v) * SV_HEIGHT - THUMB / 2,
                },
              ]}
            />
          </View>

          <View
            style={styles.hueBox}
            onLayout={e => {
              hueSize.current.w = e.nativeEvent.layout.width;
            }}
            {...hueResponder.panHandlers}>
            <Svg width="100%" height={HUE_HEIGHT} pointerEvents="none">
              <Defs>
                <LinearGradient id="cp-hue" x1="0" y1="0" x2="1" y2="0">
                  {HUE_STOPS.map((c, i) => (
                    <Stop key={i} offset={`${i / (HUE_STOPS.length - 1)}`} stopColor={c} />
                  ))}
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height={HUE_HEIGHT} rx={HUE_HEIGHT / 2} fill="url(#cp-hue)" />
            </Svg>
            <View
              pointerEvents="none"
              style={[
                styles.thumb,
                styles.hueThumb,
                {backgroundColor: hueHex, left: (hsv.h / 360) * svW - THUMB / 2},
              ]}
            />
          </View>

          <View style={styles.hexRow}>
            <View style={[styles.previewChip, {backgroundColor: hex, borderColor: t.hairline}]} />
            <TextField
              value={hexText}
              onChangeText={onHexChange}
              placeholder="#1C7ED6"
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.hexField}
            />
          </View>

          <View style={styles.actions}>
            <Button variant="ghost" size="md" label="Cancel" onPress={onClose} style={styles.actionBtn} />
            <Button
              variant="primary"
              size="md"
              label="Use colour"
              onPress={() => onConfirm(hex)}
              style={styles.actionBtn}
            />
          </View>
        </FrostedPanel>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  veil: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  title: {fontSize: 16, fontWeight: '700', marginBottom: 16},
  svBox: {
    height: SV_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 16,
  },
  hueBox: {height: HUE_HEIGHT, justifyContent: 'center', marginBottom: 16},
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 2},
    elevation: 4,
  },
  hueThumb: {top: (HUE_HEIGHT - THUMB) / 2},
  hexRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  previewChip: {width: 44, height: 44, borderRadius: 12, borderWidth: 1},
  hexField: {flex: 1},
  actions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18},
  actionBtn: {minWidth: 110},
});
