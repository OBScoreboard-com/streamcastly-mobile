import React, {useCallback, useRef, useState} from 'react';
import {
  View,
  Text,
  Image,
  Animated,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';
import {
  Backdrop,
  Button,
  CameraIcon,
  MicIcon,
  BellIcon,
  LayersIcon,
  SparklesIcon,
  ZapIcon,
  CheckIcon,
} from '../../components/ui';
import {PlatformGlyph} from '../streaming/platformIcons';
import {
  requestCameraAndMic,
  requestNotificationPermission,
  GRANTED,
} from './permissions';
import styles from './OnboardingScreen.styles';

const PERM_INDEX = 4;
const NOTIF_INDEX = 5;
const SLIDE_COUNT = 6;
const STREAM_GLYPHS = ['youtube', 'twitch', 'facebook', 'kick', 'tiktok'];

// Slide content with a scroll-linked parallax: fades, lifts and scales as it
// centres — keeps the paged flow lively while using the app's theme.
function Slide({i, scrollX, width, children}) {
  const inputRange = [(i - 1) * width, i * width, (i + 1) * width];
  const opacity = scrollX.interpolate({inputRange, outputRange: [0, 1, 0], extrapolate: 'clamp'});
  const translateY = scrollX.interpolate({inputRange, outputRange: [40, 0, 40], extrapolate: 'clamp'});
  const scale = scrollX.interpolate({inputRange, outputRange: [0.95, 1, 0.95], extrapolate: 'clamp'});
  return (
    <View style={[styles.slide, {width}]}>
      <Animated.View style={[styles.slideInner, {opacity, transform: [{translateY}, {scale}]}]}>
        {children}
      </Animated.View>
    </View>
  );
}

// Themed hero icon circle — same language as the rest of the app (glowSoft
// fill, hairline border, accent glow).
function IconBadge({t, children}) {
  return (
    <View
      style={[
        styles.iconCircle,
        {backgroundColor: t.glowSoft, borderColor: t.hairline, shadowColor: t.accent},
      ]}>
      {children}
    </View>
  );
}

function PermRow({t, icon, title, sub, granted}) {
  return (
    <View style={[styles.permRow, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
      <View style={[styles.permIcon, {backgroundColor: t.glowSoft}]}>{icon}</View>
      <View style={styles.permText}>
        <Text style={[styles.permTitle, {color: t.text}]}>{title}</Text>
        <Text style={[styles.permSub, {color: t.textMuted}]}>{sub}</Text>
      </View>
      <View
        style={[
          styles.permStatus,
          {
            borderColor: granted ? t.success : t.border,
            backgroundColor: granted ? t.success : 'transparent',
          },
        ]}>
        {granted ? <CheckIcon size={14} color="#fff" strokeWidth={3} /> : null}
      </View>
    </View>
  );
}

export default function OnboardingScreen({onDone}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const scrollRef = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [camGranted, setCamGranted] = useState(false);
  const [micGranted, setMicGranted] = useState(false);
  const [camMicRequested, setCamMicRequested] = useState(false);

  const goTo = useCallback(
    i => {
      const next = Math.max(0, Math.min(SLIDE_COUNT - 1, i));
      scrollRef.current?.scrollTo({x: next * width, animated: true});
      setIndex(next);
    },
    [width],
  );

  const onScrollEnd = useCallback(
    e => setIndex(Math.round(e.nativeEvent.contentOffset.x / width)),
    [width],
  );

  const doRequestCamMic = useCallback(async () => {
    setBusy(true);
    const r = await requestCameraAndMic();
    setCamGranted(r.camera === GRANTED);
    setMicGranted(r.microphone === GRANTED);
    setCamMicRequested(true);
    setBusy(false);
    if (r.granted) goTo(NOTIF_INDEX);
  }, [goTo]);

  const doEnableNotifs = useCallback(async () => {
    setBusy(true);
    await requestNotificationPermission();
    setBusy(false);
    onDone();
  }, [onDone]);

  let ctaLabel = 'Continue';
  let ctaOnPress = () => goTo(index + 1);
  let ctaLoading = false;
  if (index === PERM_INDEX) {
    if ((camGranted && micGranted) || camMicRequested) {
      ctaLabel = 'Continue';
      ctaOnPress = () => goTo(NOTIF_INDEX);
    } else {
      ctaLabel = 'Allow Camera & Microphone';
      ctaOnPress = doRequestCamMic;
      ctaLoading = busy;
    }
  } else if (index === NOTIF_INDEX) {
    ctaLabel = 'Enable Notifications';
    ctaOnPress = doEnableNotifs;
    ctaLoading = busy;
  }

  return (
    <View style={[styles.root, {backgroundColor: t.bg}]}>
      <Backdrop variant="screen" />

      <View style={[styles.header, {paddingTop: insets.top + 6}]}>
        {index < NOTIF_INDEX ? (
          <TouchableOpacity style={styles.skipBtn} onPress={onDone} accessibilityRole="button">
            <Text style={[styles.skipText, {color: t.textMuted}]}>Skip</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.skipBtn} />
        )}
      </View>

      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{nativeEvent: {contentOffset: {x: scrollX}}}],
          {useNativeDriver: true},
        )}
        onMomentumScrollEnd={onScrollEnd}
        style={styles.flex}>
        {/* 0 — Welcome */}
        <Slide i={0} scrollX={scrollX} width={width}>
          <Image
            source={require('../../assets/courtcast-logo.png')}
            style={[styles.brandLogo, {shadowColor: t.accent}]}
            resizeMode="cover"
          />
          <Text style={[styles.title, {color: t.text}]}>Broadcast like a pro</Text>
          <Text style={[styles.body, {color: t.textMuted}]}>
            Stream your padel, pickleball and tennis matches in real broadcast
            quality — straight from your phone.
          </Text>
        </Slide>

        {/* 1 — Overlay value */}
        <Slide i={1} scrollX={scrollX} width={width}>
          <IconBadge t={t}>
            <LayersIcon size={42} color={t.accent} strokeWidth={1.9} />
          </IconBadge>
          <Text style={[styles.title, {color: t.text}]}>A scoreboard, burned in</Text>
          <Text style={[styles.body, {color: t.textMuted}]}>
            A clean, broadcast-style scoreboard is composited right into your
            video. Your viewers see the score — no extra software.
          </Text>
        </Slide>

        {/* 2 — Stream anywhere */}
        <Slide i={2} scrollX={scrollX} width={width}>
          <IconBadge t={t}>
            <SparklesIcon size={40} color={t.accent} strokeWidth={1.9} />
          </IconBadge>
          <Text style={[styles.title, {color: t.text}]}>Stream anywhere</Text>
          <Text style={[styles.body, {color: t.textMuted}]}>
            Go live to YouTube, Twitch, Facebook, Kick or any custom RTMP
            destination — even several at once.
          </Text>
          <View style={styles.glyphRow}>
            {STREAM_GLYPHS.map(id => (
              <View
                key={id}
                style={[styles.glyphChip, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
                <PlatformGlyph id={id} size={24} accent={t.accent} />
              </View>
            ))}
          </View>
        </Slide>

        {/* 3 — How it works */}
        <Slide i={3} scrollX={scrollX} width={width}>
          <IconBadge t={t}>
            <ZapIcon size={40} color={t.accent} strokeWidth={1.9} />
          </IconBadge>
          <Text style={[styles.title, {color: t.text}]}>Live in three taps</Text>
          <Text style={[styles.body, {color: t.textMuted}]}>
            From template to broadcast in under a minute.
          </Text>
          <View style={[styles.stepsCard, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
            {[
              {n: '1', title: 'Pick a template', sub: 'Teams, scoring and overlay, saved for next time.'},
              {n: '2', title: 'Frame your court', sub: 'Position the scoreboard and check your shot.'},
              {n: '3', title: 'Go live', sub: 'Stream to your platform with one tap.'},
            ].map((s, i) => (
              <View key={s.n}>
                {i > 0 ? <View style={[styles.stepDivider, {backgroundColor: t.hairline}]} /> : null}
                <View style={styles.stepRow}>
                  <View style={[styles.stepNum, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
                    <Text style={[styles.stepNumText, {color: t.accent}]}>{s.n}</Text>
                  </View>
                  <View style={styles.stepText}>
                    <Text style={[styles.stepTitle, {color: t.text}]}>{s.title}</Text>
                    <Text style={[styles.stepSub, {color: t.textMuted}]}>{s.sub}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </Slide>

        {/* 4 — Permissions */}
        <Slide i={4} scrollX={scrollX} width={width}>
          <IconBadge t={t}>
            <CameraIcon size={40} color={t.accent} strokeWidth={1.9} />
          </IconBadge>
          <Text style={[styles.title, {color: t.text}]}>Camera & microphone</Text>
          <Text style={[styles.body, {color: t.textMuted}]}>
            We need your camera and mic to capture and broadcast your match.
            Nothing is recorded or shared without you going live.
          </Text>
          <View style={styles.permList}>
            <PermRow
              t={t}
              icon={<CameraIcon size={20} color={t.accent} />}
              title="Camera"
              sub="Capture your court in HD"
              granted={camGranted}
            />
            <PermRow
              t={t}
              icon={<MicIcon size={20} color={t.accent} />}
              title="Microphone"
              sub="Include match audio"
              granted={micGranted}
            />
          </View>
          {camMicRequested && !(camGranted && micGranted) ? (
            <Text style={[styles.permHint, {color: t.textFaint}]}>
              You can grant these later in Settings — you'll need them before
              going live.
            </Text>
          ) : null}
        </Slide>

        {/* 5 — Notifications */}
        <Slide i={5} scrollX={scrollX} width={width}>
          <IconBadge t={t}>
            <BellIcon size={40} color={t.accent} strokeWidth={1.9} />
          </IconBadge>
          <Text style={[styles.title, {color: t.text}]}>Stay in the loop</Text>
          <Text style={[styles.body, {color: t.textMuted}]}>
            Get a heads-up when your stream connects, reconnects, or drops — so
            you can fix it without watching the screen.
          </Text>
        </Slide>
      </Animated.ScrollView>

      <View style={[styles.footer, {paddingBottom: insets.bottom + 16}]}>
        <View style={styles.dots}>
          {Array.from({length: SLIDE_COUNT}).map((_, i) => {
            const active = i === index;
            return (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    width: active ? 26 : 8,
                    backgroundColor: active ? t.accent : t.border,
                  },
                ]}
              />
            );
          })}
        </View>
        <Button
          variant="primary"
          size="lg"
          label={ctaLabel}
          onPress={ctaOnPress}
          loading={ctaLoading}
          style={styles.cta}
        />
        {index === NOTIF_INDEX ? (
          <TouchableOpacity style={styles.laterBtn} onPress={onDone} accessibilityRole="button">
            <Text style={[styles.laterText, {color: t.textMuted}]}>Maybe later</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}
