import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  View,
  Text,
  Modal,
  Animated,
  Platform,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import FrostedPanel from './FrostedPanel';

// The panel animates (fade / slide), so it needs the animated flavour. Created
// at module scope: createAnimatedComponent inside render returns a NEW component
// type every time, which remounts the subtree on each render.
const AnimatedFrostedPanel = Animated.createAnimatedComponent(FrostedPanel);

// App-wide center dialog — replaces native Alert.alert with a themed modal.
//
// Imperative API (near drop-in for Alert.alert), callable from anywhere:
//   dialog.alert(title, message?, buttons?)
//     buttons: [{ text, onPress?, style? }]   style: 'cancel' | 'destructive' | 'default'
//   dialog.confirm({ title, message, confirmLabel?, cancelLabel?, destructive? }) → Promise<boolean>
//
// A <DialogProvider> mounted at the app root registers the real handler. Calls
// made before it mounts are dropped (the provider is always present in App).
let _handler = null;

export const dialog = {
  alert(title, message, buttons) {
    if (_handler) _handler({title, message, buttons});
  },
  confirm({title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', destructive = false}) {
    return new Promise(resolve => {
      dialog.alert(title, message, [
        {text: cancelLabel, style: 'cancel', onPress: () => resolve(false)},
        {text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true)},
      ]);
    });
  },
};

const DialogContext = createContext(dialog);
export const useDialog = () => useContext(DialogContext);

export function DialogProvider({children}) {
  const [current, setCurrent] = useState(null);
  const queueRef = useRef([]);
  const showingRef = useRef(false);
  const fade = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;

  const present = useCallback(cfg => {
    showingRef.current = true;
    setCurrent(cfg);
  }, []);

  const show = useCallback(
    cfg => {
      if (showingRef.current) queueRef.current.push(cfg);
      else present(cfg);
    },
    [present],
  );

  useEffect(() => {
    _handler = show;
    return () => {
      if (_handler === show) _handler = null;
    };
  }, [show]);

  // Animate in whenever a new dialog becomes current.
  useEffect(() => {
    if (!current) return;
    fade.setValue(0);
    scale.setValue(0.92);
    Animated.parallel([
      Animated.timing(fade, {toValue: 1, duration: 160, useNativeDriver: true}),
      Animated.spring(scale, {toValue: 1, useNativeDriver: true, friction: 9, tension: 110}),
    ]).start();
  }, [current, fade, scale]);

  // The pressed button's action, held until this dialog is really gone. Cleared
  // as it fires so the two paths below can't run it twice.
  const pendingRef = useRef(null);
  const runPending = useCallback(() => {
    const fn = pendingRef.current;
    pendingRef.current = null;
    if (fn) fn();
  }, []);

  // `after` runs only once the dialog is GONE — not merely faded out, but
  // unmounted at the NATIVE level. See the note in DialogView.press.
  const dismiss = useCallback(
    after => {
      pendingRef.current = after || null;
      Animated.parallel([
        Animated.timing(fade, {toValue: 0, duration: 140, useNativeDriver: true}),
        Animated.timing(scale, {toValue: 0.96, duration: 140, useNativeDriver: true}),
      ]).start(() => {
        const next = queueRef.current.shift();
        if (next) {
          // The Modal stays mounted for the queued dialog, so no dismissal is
          // coming — nothing to wait for.
          present(next);
          runPending();
          return;
        }
        showingRef.current = false;
        setCurrent(null);
        // setCurrent(null) only *schedules* the unmount, and the native
        // dismissal that follows is itself async. Modal.onDismiss is the one
        // signal that it has actually finished — but it is iOS-only, so
        // Android (and any case where it doesn't arrive) falls back to a timer.
        // Whichever fires first wins; runPending is idempotent.
        setTimeout(runPending, Platform.OS === 'ios' ? 350 : 0);
      });
    },
    [fade, scale, present, runPending],
  );

  return (
    <DialogContext.Provider value={dialog}>
      {children}
      <DialogView
        current={current}
        fade={fade}
        scale={scale}
        onDismiss={dismiss}
        onNativeDismissed={runPending}
      />
    </DialogContext.Provider>
  );
}

function DialogView({current, fade, scale, onDismiss, onNativeDismissed}) {
  const {palette: t} = useTheme();
  if (!current) return null;

  const {title, message} = current;
  const buttons = current.buttons && current.buttons.length ? current.buttons : [{text: 'OK', style: 'default'}];
  const isRow = buttons.length === 2;

  // Dismiss FIRST, then run the action — never the other way round.
  //
  // This <Modal> is a real UIViewController on iOS. Running onPress while it is
  // still mounted (or still tearing down) lets the action present something else
  // — RevenueCat's paywall, an image picker, a share sheet — on top of a
  // controller that is on its way out, and UIKit kills the new presentation with
  // it. "View plans" from the stream-limit dialog did exactly that: the paywall
  // presented and instantly resolved CANCELLED, so the app bounced straight back
  // to Home. The same navigate() from Settings, with no dialog in the way, was
  // always fine. Waiting for a frame is not enough — see dismiss(), which waits
  // for the Modal's real native dismissal.
  const press = b => onDismiss(b.onPress);

  const onRequestClose = () => onDismiss(buttons.find(b => b.style === 'cancel')?.onPress);

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={onRequestClose}
      onDismiss={onNativeDismissed}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.center}>
        <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: t.overlay, opacity: fade}]} />
        <AnimatedFrostedPanel
          style={[
            styles.card,
            {
              borderColor: t.hairline,
              shadowColor: t.shadow,
              opacity: fade,
              transform: [{scale}],
            },
          ]}>
          {title ? <Text style={[styles.title, {color: t.text, fontFamily: t.fontFamily}]}>{title}</Text> : null}
          {message ? <Text style={[styles.message, {color: t.textMuted, fontFamily: t.fontFamily}]}>{message}</Text> : null}
          <View style={[styles.actions, isRow ? styles.actionsRow : styles.actionsCol]}>
            {buttons.map((b, i) => (
              <DialogButton key={i} button={b} t={t} row={isRow} onPress={() => press(b)} />
            ))}
          </View>
        </AnimatedFrostedPanel>
      </View>
    </Modal>
  );
}

function DialogButton({button, t, row, onPress}) {
  const style = button.style;
  let bg = t.accent;
  let color = t.accentOn || '#fff';
  let borderColor = 'transparent';
  let borderWidth = 0;
  if (style === 'destructive') {
    bg = t.danger;
  } else if (style === 'cancel') {
    bg = t.surfaceMuted;
    color = t.text;
    borderColor = t.border;
    borderWidth = 1;
  }
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      style={[
        styles.btn,
        row && styles.btnRow,
        {backgroundColor: bg, borderColor, borderWidth},
      ]}>
      <Text style={[styles.btnText, {color, fontFamily: t.fontFamily}]} numberOfLines={1}>
        {button.text}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32},
  card: {
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
    shadowOpacity: 0.5,
    shadowRadius: 28,
    shadowOffset: {width: 0, height: 16},
    elevation: 24,
  },
  title: {fontSize: 18, fontWeight: '700', letterSpacing: -0.3, textAlign: 'center'},
  message: {fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8},
  actions: {marginTop: 22},
  actionsRow: {flexDirection: 'row', gap: 10},
  actionsCol: {flexDirection: 'column', gap: 10},
  btn: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRow: {flex: 1},
  btnText: {fontSize: 15, fontWeight: '700', letterSpacing: 0.2},
});
