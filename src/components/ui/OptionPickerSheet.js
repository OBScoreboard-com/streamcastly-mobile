import React, {useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  Animated,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';
import {CheckIcon} from './icons';
import FrostedPanel from './FrostedPanel';

// The panel animates (fade / slide), so it needs the animated flavour. Created
// at module scope: createAnimatedComponent inside render returns a NEW component
// type every time, which remounts the subtree on each render.
const AnimatedFrostedPanel = Animated.createAnimatedComponent(FrostedPanel);

// A focused bottom-sheet option picker — slide-up panel listing mutually
// exclusive options with a check on the active one. Mirrors StreamConfigSheet's
// mount-through-exit animation. Used by the Stream Quality list rows.
//
// Props:
//   visible, title, onClose
//   options       [{label, value, sublabel?}]
//   selectedValue the currently selected option's value
//   onSelect(value)  called with the chosen value (sheet closes via onClose)
export default function OptionPickerSheet({visible, title, options = [], selectedValue, onSelect, onClose}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();

  const [mounted, setMounted] = useState(visible);
  const slide = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.timing(fade, {toValue: 1, duration: 200, useNativeDriver: true}),
        Animated.spring(slide, {toValue: 1, useNativeDriver: true, friction: 11, tension: 90}),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(fade, {toValue: 0, duration: 170, useNativeDriver: true}),
        Animated.timing(slide, {toValue: 0, duration: 190, useNativeDriver: true}),
      ]).start(({finished}) => {
        if (finished) setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted) return null;

  const translateY = slide.interpolate({inputRange: [0, 1], outputRange: [500, 0]});

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: t.overlay, opacity: fade}]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Dismiss" />
        </Animated.View>

        <AnimatedFrostedPanel
          style={[
            styles.panel,
            {
              borderColor: t.hairline,
              shadowColor: t.shadow,
              paddingBottom: insets.bottom + 10,
              transform: [{translateY}],
            },
          ]}>
          <View style={[styles.grabber, {backgroundColor: t.border}]} />
          {title ? <Text style={[styles.title, {color: t.text, fontFamily: t.fontFamily}]}>{title}</Text> : null}

          {options.map(opt => {
            const active = opt.value === selectedValue;
            return (
              <TouchableOpacity
                key={String(opt.value)}
                activeOpacity={0.7}
                onPress={() => onSelect(opt.value)}
                style={[styles.option, {borderColor: t.hairline}]}>
                {opt.icon ? <View style={styles.optionIcon}>{opt.icon}</View> : null}
                <View style={styles.optionText}>
                  <Text style={[styles.optionLabel, {color: active ? t.accent : t.text, fontFamily: t.fontFamily}]}>
                    {opt.label}
                  </Text>
                  {opt.sublabel ? (
                    <Text style={[styles.optionSub, {color: t.textSubtle, fontFamily: t.fontFamily}]}>{opt.sublabel}</Text>
                  ) : null}
                </View>
                {active ? <CheckIcon size={18} color={t.accent} strokeWidth={2.5} /> : null}
              </TouchableOpacity>
            );
          })}
        </AnimatedFrostedPanel>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {flex: 1, justifyContent: 'flex-end'},
  panel: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 20,
    shadowOpacity: 0.45,
    shadowRadius: 28,
    shadowOffset: {width: 0, height: -8},
    elevation: 24,
  },
  grabber: {width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14},
  title: {fontSize: 18, fontWeight: '700', letterSpacing: -0.3, marginBottom: 6},
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 15,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  optionIcon: {width: 24, alignItems: 'center', justifyContent: 'center'},
  optionText: {flex: 1},
  optionLabel: {fontSize: 16, fontWeight: '700'},
  optionSub: {fontSize: 13, marginTop: 2},
});
