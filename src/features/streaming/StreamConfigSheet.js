import React, {useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  Animated,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';
import {
  TextField,
  Button,
  SectionLabel,
  HelperText,
  EyeIcon,
  EyeOffIcon,
  ChevronDownIcon,
  CheckIcon,
} from '../../components/ui';
import {PlatformGlyph} from './platformIcons';
import FrostedPanel from '../../components/ui/FrostedPanel';

// Module scope: createAnimatedComponent inside render returns a NEW component
// type each time, which remounts the subtree on every render.
const AnimatedFrostedPanel = Animated.createAnimatedComponent(FrostedPanel);

// Per-destination configuration bottom sheet. Replaces the inline key/URL
// inputs with a focused, contextual form that slides up over the setup screen.
//
// Fields shown depend on the platform:
//   streamKey (YouTube/Twitch) — read-only ingest, Stream key, channel handle
//   fullUrl   (TikTok)         — Stream URL
//   custom                     — Stream URL, Stream key, Display name,
//                                + Advanced (RTMP username / password)
//
// The sheet owns a draft of the values while open and hands the whole draft
// back via onSave; the screen maps it onto its own state. `draft` keys:
//   { value, handle, key, name, user, pass }
// where `value` is the stream key (streamKey mode) or the RTMP URL (url modes).
export default function StreamConfigSheet({
  visible,
  platform,
  initial,
  onCancel,
  onSave,
  connection,
  connecting,
  onConnect,
  onDisconnect,
}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();

  // Keep the sheet mounted through the exit animation.
  const [mounted, setMounted] = useState(visible);
  const slide = useRef(new Animated.Value(0)).current; // 0 hidden → 1 shown
  const fade = useRef(new Animated.Value(0)).current;

  const [draft, setDraft] = useState(initial || {});
  const [showKey, setShowKey] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Reset the draft from props each time the sheet opens.
  useEffect(() => {
    if (visible) {
      setDraft(initial || {});
      setShowKey(false);
      setShowPass(false);
      setShowAdvanced(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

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

  if (!mounted || !platform) return null;

  const set = (k, v) => setDraft(d => ({...d, [k]: v}));
  const isCustom = platform.id === 'custom';
  const isStreamKey = platform.inputMode === 'streamKey';
  const isUrlPlusKey = platform.inputMode === 'urlPlusKey';
  const keyRequired = !!platform.keyRequired;
  const supportsHandle = !!platform.buildWatchUrl?.('placeholder');
  // Ingest endpoint for display (the URL we build the key onto).
  const ingest = isStreamKey
    ? String(platform.buildUrl('')).replace(/\/$/, '')
    : null;

  const oauth = !!platform.oauth;
  const isConnected = oauth && !!connection;
  // Manual key/URL fields are hidden once an OAuth account is connected.
  const showManual = !isConnected;

  const valueStr = String(draft.value || '').trim();
  const valueFilled = !!valueStr;
  // URL modes must start with an rtmp scheme; stream-key mode is exempt.
  const urlInvalid = !isStreamKey && valueFilled && !/^rtmps?:\/\//i.test(valueStr);
  const keyMissing = keyRequired && !String(draft.key || '').trim();
  const canSave = isConnected || (valueFilled && !urlInvalid && !keyMissing);

  const subtitle = isStreamKey
    ? 'Connect with your stream key'
    : isCustom
    ? 'Custom RTMP destination'
    : isUrlPlusKey
    ? 'Server URL + stream key'
    : 'Paste your full server URL';

  const translateY = slide.interpolate({inputRange: [0, 1], outputRange: [700, 0]});

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onCancel}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: t.overlay, opacity: fade}]}>
          <Pressable style={styles.fill} onPress={onCancel} accessibilityLabel="Dismiss" />
        </Animated.View>

        <KeyboardAvoidingView
          style={styles.kav}
          pointerEvents="box-none"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <AnimatedFrostedPanel
            style={[
              styles.panel,
              {
                borderColor: t.hairline,
                shadowColor: t.shadow,
                paddingBottom: insets.bottom + 16,
                transform: [{translateY}],
              },
            ]}>
            <View style={[styles.grabber, {backgroundColor: t.border}]} />

            <View style={styles.header}>
              <Text style={[styles.title, {color: t.text}]}>{platform.label}</Text>
              <Text style={[styles.subtitle, {color: t.textSubtle}]}>
                {subtitle}
              </Text>
            </View>

            <ScrollView
              style={styles.body}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {oauth ? (
                isConnected ? (
                  <View
                    style={[
                      styles.connCard,
                      {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
                    ]}>
                    <View style={styles.connRow}>
                      <PlatformGlyph id={platform.id} size={22} accent={t.accent} />
                      <View style={styles.connInfo}>
                        <View style={styles.connTitleRow}>
                          <Text style={[styles.connTitle, {color: t.text}]}>Connected</Text>
                          <View style={[styles.connBadge, {backgroundColor: t.success}]}>
                            <CheckIcon size={10} color="#fff" strokeWidth={3.5} />
                          </View>
                        </View>
                        <Text style={[styles.connSub, {color: t.textSubtle}]} numberOfLines={1}>
                          {connection.title}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={onDisconnect} hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                        <Text style={[styles.connDisconnect, {color: t.danger}]}>Disconnect</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={[styles.connNote, {color: t.textFaint}]}>
                      We’ll create the broadcast automatically when you go live.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.connectWrap}>
                    <Button
                      label={connecting ? 'Connecting…' : `Connect ${platform.label}`}
                      loading={connecting}
                      onPress={onConnect}
                    />
                    <View style={styles.orRow}>
                      <View style={[styles.orLine, {backgroundColor: t.border}]} />
                      <Text style={[styles.orText, {color: t.textSubtle}]}>
                        or enter a stream key
                      </Text>
                      <View style={[styles.orLine, {backgroundColor: t.border}]} />
                    </View>
                  </View>
                )
              ) : null}

              {showManual ? (
              <>
              {ingest ? (
                <View style={styles.ingestBox}>
                  <Text style={[styles.ingestLabel, {color: t.textSubtle}]}>INGEST URL</Text>
                  <Text style={[styles.ingestUrl, {color: t.textMuted}]} numberOfLines={1}>
                    {ingest}
                  </Text>
                </View>
              ) : null}

              {/* Primary value — stream key for streamKey mode, URL otherwise. */}
              <SectionLabel>{isStreamKey ? 'STREAM KEY' : platform.inputLabel}</SectionLabel>
              <TextField
                placeholder={isStreamKey ? 'Paste your stream key' : platform.inputPlaceholder}
                value={draft.value || ''}
                onChangeText={v => set('value', v)}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry={isStreamKey && !showKey}
                rightSlot={
                  isStreamKey ? (
                    <TouchableOpacity
                      onPress={() => setShowKey(s => !s)}
                      hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
                      accessibilityRole="button"
                      accessibilityLabel={showKey ? 'Hide key' : 'Show key'}>
                      {showKey ? (
                        <EyeOffIcon color={t.textSubtle} />
                      ) : (
                        <EyeIcon color={t.textSubtle} />
                      )}
                    </TouchableOpacity>
                  ) : null
                }
              />
              {urlInvalid ? (
                <Text style={[styles.errText, {color: t.danger}]}>
                  Must start with rtmp:// or rtmps://
                </Text>
              ) : null}

              {/* URL + separate key (Custom RTMP). */}
              {isUrlPlusKey ? (
                <>
                  <SectionLabel style={styles.gap}>
                    STREAM KEY{keyRequired ? '' : ' (OPTIONAL)'}
                  </SectionLabel>
                  <TextField
                    placeholder={
                      isCustom ? 'Appended to the URL if your host needs it' : 'Paste your stream key'
                    }
                    value={draft.key || ''}
                    onChangeText={v => set('key', v)}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </>
              ) : null}

              {supportsHandle ? (
                <>
                  <SectionLabel style={styles.gap}>{platform.handleLabel} (OPTIONAL)</SectionLabel>
                  <TextField
                    placeholder={platform.handlePlaceholder}
                    value={draft.handle || ''}
                    onChangeText={v => set('handle', v)}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <HelperText style={styles.helperTight}>
                    Used to build a shareable “watch live” link.
                  </HelperText>
                </>
              ) : null}

              {isCustom ? (
                <>
                  <SectionLabel style={styles.gap}>DISPLAY NAME (OPTIONAL)</SectionLabel>
                  <TextField
                    placeholder="e.g. Club RTMP server"
                    value={draft.name || ''}
                    onChangeText={v => set('name', v)}
                  />

                  <TouchableOpacity
                    style={styles.advToggle}
                    activeOpacity={0.7}
                    onPress={() => setShowAdvanced(s => !s)}>
                    <Text style={[styles.advText, {color: t.textMuted}]}>
                      Advanced authentication
                    </Text>
                    <Animated.View style={showAdvanced ? styles.chevUp : null}>
                      <ChevronDownIcon size={18} color={t.textSubtle} />
                    </Animated.View>
                  </TouchableOpacity>

                  {showAdvanced ? (
                    <View>
                      <SectionLabel tone="sub">Username</SectionLabel>
                      <TextField
                        placeholder="RTMP username"
                        value={draft.user || ''}
                        onChangeText={v => set('user', v)}
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                      <SectionLabel tone="sub">Password</SectionLabel>
                      <TextField
                        placeholder="RTMP password"
                        value={draft.pass || ''}
                        onChangeText={v => set('pass', v)}
                        autoCapitalize="none"
                        autoCorrect={false}
                        secureTextEntry={!showPass}
                        rightSlot={
                          <TouchableOpacity
                            onPress={() => setShowPass(s => !s)}
                            hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
                            accessibilityRole="button"
                            accessibilityLabel={showPass ? 'Hide password' : 'Show password'}>
                            {showPass ? (
                              <EyeOffIcon color={t.textSubtle} />
                            ) : (
                              <EyeIcon color={t.textSubtle} />
                            )}
                          </TouchableOpacity>
                        }
                      />
                    </View>
                  ) : null}
                </>
              ) : null}

              {platform.id === 'tiktok' ? (
                <HelperText style={styles.helperTight}>
                  Copy the full Server URL from TikTok Live Studio (it already
                  contains your key).
                </HelperText>
              ) : null}
              </>
              ) : null}
            </ScrollView>

            <View style={styles.actions}>
              <Button variant="ghost" label="Cancel" onPress={onCancel} style={styles.cancelBtn} />
              <Button
                label={isConnected ? 'Done' : 'Save'}
                onPress={() => onSave(draft)}
                disabled={!canSave}
                style={styles.saveBtn}
              />
            </View>
          </AnimatedFrostedPanel>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {flex: 1},
  kav: {flex: 1, justifyContent: 'flex-end'},
  panel: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 20,
    maxHeight: '88%',
    shadowOpacity: 0.45,
    shadowRadius: 28,
    shadowOffset: {width: 0, height: -8},
    elevation: 24,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {marginBottom: 16},
  title: {fontSize: 20, fontWeight: '700', letterSpacing: -0.4},
  subtitle: {fontSize: 13, marginTop: 3},
  body: {flexGrow: 0},
  connectWrap: {marginBottom: 4},
  orRow: {flexDirection: 'row', alignItems: 'center', marginVertical: 18},
  orLine: {flex: 1, height: 1},
  orText: {marginHorizontal: 12, fontSize: 11, fontWeight: '600', letterSpacing: 0.4},
  connCard: {borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 4},
  connRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  connInfo: {flex: 1},
  connTitleRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  connTitle: {fontSize: 14, fontWeight: '700'},
  connBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connSub: {fontSize: 13, marginTop: 2},
  connDisconnect: {fontSize: 13, fontWeight: '700'},
  connNote: {fontSize: 12, lineHeight: 16, marginTop: 12},
  ingestBox: {marginBottom: 16},
  ingestLabel: {fontSize: 10, fontWeight: '700', letterSpacing: 0.4, marginBottom: 4},
  ingestUrl: {fontSize: 13, fontWeight: '600'},
  gap: {marginTop: 16},
  errText: {fontSize: 13, fontWeight: '600', marginTop: 6},
  helperTight: {marginTop: 8, marginBottom: 0},
  advToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    marginTop: 4,
  },
  advText: {fontSize: 14, fontWeight: '700'},
  chevUp: {transform: [{rotate: '180deg'}]},
  actions: {flexDirection: 'row', gap: 12, marginTop: 16},
  cancelBtn: {flex: 1},
  saveBtn: {flex: 2},
});
