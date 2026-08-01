import React, { useEffect, useRef, useState } from 'react';
import { View, Image, ActivityIndicator, InteractionManager, StyleSheet, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import TemplatesScreen from '../features/templates/TemplatesScreen';
import TemplateEditorScreen from '../features/templates/TemplateEditorScreen';
import StreamDetailScreen from '../features/templates/StreamDetailScreen';
import StreamTypeScreen from '../features/streaming/StreamTypeScreen';
import StreamSetupScreen from '../features/streaming/StreamSetupScreen';
import CommonOverlaysScreen from '../features/streaming/CommonOverlaysScreen';
// Temporarily disabled — the "Place your scoreboard" preview step is bypassed
// (see the commented <Stack.Screen name="StreamPreview"> below). Keep the import
// so re-enabling is a one-line change.
// eslint-disable-next-line no-unused-vars
import StreamPreviewScreen from '../features/streaming/StreamPreviewScreen';
import StreamScreen from '../features/streaming/StreamScreen';
import StreamDestinationsScreen from '../features/streaming/StreamDestinationsScreen';
import LoginScreen from '../features/auth/LoginScreen';
import RegisterScreen from '../features/auth/RegisterScreen';
import SettingsScreen from '../features/settings/SettingsScreen';
import MatchHistoryScreen from '../features/history/MatchHistoryScreen';
import TeamsScreen from '../features/teams/TeamsScreen';
import MediaScreen from '../features/media/MediaScreen';
import GoLiveScreen from '../features/streaming/GoLiveScreen';
import TeamEditorScreen from '../features/teams/TeamEditorScreen';
import PaywallScreen from '../features/billing/PaywallScreen';
import OnboardingScreen from '../features/onboarding/OnboardingScreen';
import { ensureOnboardingStream, consumeFunnelHandoff } from '../features/onboarding/profile';
import { orientationOf, screenOrientation } from '../features/streaming/orientation';
import { useAuth } from '../features/auth/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { VideoIcon, TeamsIcon, SettingsIcon, ImageIcon, LiveIcon } from '../components/ui';
import { ONBOARDING_DONE_KEY } from '../utils/preferences';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const ONBOARDING_KEY = ONBOARDING_DONE_KEY;

// Tab glyphs are drawn larger and lighter than the app's default icon weight —
// a bigger glyph on a thinner stroke, which is what gives HugeIcons-style sets
// their airier feel. At tab-bar scale a 2px stroke reads as heavy and closes up
// the counters in Teams/Settings.
function tabIcon(routeName, color, size) {
  const props = { color, size: size ?? 25, strokeWidth: 1.7 };
  switch (routeName) {
    case 'Templates':
      // A stream, not a home screen. The house was left over from when this tab
      // was called Home; it now lists saved broadcasts, and VideoIcon is the
      // same glyph the GO LIVE screen uses for the button that comes here.
      return <VideoIcon {...props} />;
    case 'Teams':
      return <TeamsIcon {...props} />;
    case 'Media':
      return <ImageIcon {...props} />;
    case 'Settings':
      return <SettingsIcon {...props} />;
    default:
      return null;
  }
}

// The raised centre action. Rendered as the tab's button so it keeps real tab
// semantics — focus effects, accessibility, the active state — while looking
// like the primary control it is. Lifted above the bar because a flat fifth
// icon would read as another destination rather than the thing the app is for.
function GoLiveTabButton({ onPress, accessibilityState, children }) {
  const { palette: t } = useTheme();
  const focused = accessibilityState?.selected;
  return (
    <View style={styles.goLiveSlot} pointerEvents="box-none">
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.88}
        accessibilityRole="button"
        accessibilityState={accessibilityState}
        accessibilityLabel="Go live"
        // Accent, never danger. Red is this app's "you are live" signal and
        // CLAUDE.md keeps it unmistakable — a tab that merely opens the
        // viewfinder must not wear it, or the one control that actually starts
        // a broadcast (the GO LIVE button on the screen itself) stops being the
        // only red thing. Focus is shown by deepening, not by changing hue.
        style={[
          styles.goLiveBtn,
          {
            backgroundColor: focused ? t.accentDeep : t.accent,
            borderColor: t.elevated,
            shadowColor: t.shadow,
          },
        ]}>
        {/* Icon only — rendering the default tab children here gave the
            circle unbounded content and stretched it into a tall blob. */}
        <LiveIcon size={24} color="#FFFFFF" strokeWidth={2} />
      </TouchableOpacity>
    </View>
  );
}

// Bottom tabs: Streams, Teams, [GO LIVE], Media, Settings. History moved into
// Settings — it is a place you visit after a match, not one of the four things
// you do. The streaming flow and the editors live on the root stack so they
// push over the tab bar.
function MainTabs({ navigation }) {
  const { palette: t } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  // Post-funnel handoff, fired at the TAB level so it works no matter which
  // tab the app opens on. The navigator lands on GoLive, but a user who just
  // built a stream in the funnel should arrive INSIDE that stream — the old
  // handoff lived in TemplatesScreen's focus effect and never fired until the
  // Streams tab was tapped. Order matters: resolve the stream FIRST, and only
  // then spend the one-shot flag immediately before navigating, so an offline
  // failure leaves the flag for the next launch. TemplatesScreen keeps its
  // own copy as the fallback; whichever consumes first wins, the other no-ops.
  const handoffRanRef = useRef(false);
  useEffect(() => {
    if (!user || handoffRanRef.current) return;
    handoffRanRef.current = true;
    let alive = true;
    (async () => {
      const res = await ensureOnboardingStream(user.id);
      if (!alive || !res?.template?.id) return;
      if (!(await consumeFunnelHandoff())) return;
      InteractionManager.runAfterInteractions(() => {
        // Select the Streams tab first so backing out of the hub lands on the
        // stream list, then push the hub itself.
        navigation.navigate('MainTabs', { screen: 'Templates' });
        navigation.navigate('StreamDetail', { templateId: res.template.id });
      });
    })();
    return () => {
      alive = false;
    };
  }, [user, navigation]);

  return (
    <Tab.Navigator
      // The app opens on the viewfinder: the common intent is to broadcast, and
      // landing on a list of saved streams puts a screen between the user and
      // that. Streams is one tap away.
      initialRouteName="GoLive"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.textSubtle,
        // Elevated tone + a soft upward shadow so the bar lifts off the
        // content instead of blending into the screen. Extra top padding +
        // height give the icons room to breathe.
        tabBarStyle: {
          backgroundColor: t.elevated,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: t.hairline,
          // Taller than a stock bar: the centre action overhangs the top edge,
          // so the row needs headroom or the circle crowds the icons either
          // side of it.
          height: 72 + insets.bottom,
          paddingTop: 10,
          paddingBottom: insets.bottom + 6,
          shadowColor: t.shadow,
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.22,
          shadowRadius: 14,
          elevation: 20,
        },
        tabBarItemStyle: { paddingTop: 4 },
        // Fixed gap under the glyph so all four labels share one baseline —
        // without it the label rides directly under whatever height the icon
        // happened to render at.
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginTop: 3 },
        tabBarIcon: ({ color, size }) => tabIcon(route.name, color, size),
      })}>
      <Tab.Screen name="Templates" component={TemplatesScreen} options={{ title: 'Streams' }} />
      <Tab.Screen name="Teams" component={TeamsScreen} options={{ title: 'Teams' }} />
      {/* Centre slot. Its own tab so the OS back stack and focus effects work
          normally (the camera starts/stops on focus), but presented as a raised
          action rather than a labelled tab — it is the app's primary verb, not
          a peer of Teams and Media. */}
      <Tab.Screen
        name="GoLive"
        component={GoLiveScreen}
        options={{
          title: 'Go Live',
          tabBarLabel: () => null,
          tabBarButton: GoLiveTabButton,
        }}
      />
      <Tab.Screen name="Media" component={MediaScreen} options={{ title: 'Media' }} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
    </Tab.Navigator>
  );
}

// Themed launch/splash — matches the dark-forward default so there's no white
// flash on cold start.
function Splash() {
  const { palette: t } = useTheme();
  return (
    <View style={[styles.splash, { backgroundColor: t.bg }]}>
      <Image
        source={require('../assets/images/streamcastly-logo.png')}
        style={styles.splashLogo}
        resizeMode="cover"
      />
      <ActivityIndicator size="large" color={t.accent} style={styles.splashSpinner} />
    </View>
  );
}

export default function AppNavigator() {
  const { user, initializing } = useAuth();
  const [onboarded, setOnboarded] = useState(null);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then(v => {
        if (!cancelled) setOnboarded(v === '1');
      })
      .catch(() => {
        if (!cancelled) setOnboarded(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const completeOnboarding = async () => {
    setOnboarded(true);
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, '1');
    } catch { }
  };

  if (initializing || onboarded === null) {
    return <Splash />;
  }

  if (!onboarded) {
    return <OnboardingScreen onDone={completeOnboarding} />;
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, orientation: 'portrait' }}>
      {user ? (
        <>
          <Stack.Screen name="MainTabs" component={MainTabs} options={{ orientation: 'portrait' }} />
          <Stack.Screen name="TemplateEditor" component={TemplateEditorScreen} options={{ orientation: 'portrait' }} />
          <Stack.Screen name="StreamDetail" component={StreamDetailScreen} options={{ orientation: 'portrait' }} />
          <Stack.Screen name="StreamType" component={StreamTypeScreen} options={{ orientation: 'portrait' }} />
          <Stack.Screen name="StreamSetup" component={StreamSetupScreen} options={{ orientation: 'portrait' }} />
          <Stack.Screen name="CommonOverlays" component={CommonOverlaysScreen} options={{ orientation: 'portrait' }} />
          <Stack.Screen name="StreamDestinations" component={StreamDestinationsScreen} options={{ orientation: 'portrait' }} />
          {/* "Place your scoreboard" preview step — temporarily disabled; the
              setup flow now goes straight to the live screen. Re-enable this
              (and the navigate('StreamPreview') call in StreamSetupScreen) to
              bring the drag-to-place preview back. */}
          {/* <Stack.Screen
            name="StreamPreview"
            component={StreamPreviewScreen}
            // Disable swipe-back: it conflicts with dragging the scoreboard
            // overlay (a rightward drag was popping the screen).
            options={{orientation: 'landscape', gestureEnabled: false}}
          /> */}
          {/* The ONLY screen whose orientation is decided at runtime. The lock
              itself is unchanged — a broadcast still cannot rotate once it has
              begun — but which way it locks now comes from the stream's own
              encoded frame size, so a 9:16 stream opens upright. Derived from
              streamConfig rather than a separate param: the dimensions handed
              to the encoder are the one fact that cannot disagree with itself.
              Falls back to landscape for any legacy route that passes none. */}
          <Stack.Screen
            name="Stream"
            component={StreamScreen}
            options={({ route }) => ({
              orientation: screenOrientation(
                orientationOf(
                  route.params?.streamConfig?.width,
                  route.params?.streamConfig?.height,
                ),
              ),
              gestureEnabled: false,
              // PRISM-style single-surface feel: the camera session is handed
              // over warm and (with Auto format) the orientation already
              // matches the hold, so a fade reads as the viewfinder's chrome
              // swapping to the live console in place — not a screen change.
              // A slide push here is what made go-live feel like leaving.
              animation: 'fade',
              animationDuration: 150,
            })}
          />
          <Stack.Screen name="TeamEditor" component={TeamEditorScreen} options={{ orientation: 'portrait' }} />
          {/* No longer a tab — reached from Settings. Match history is where
              you go after a broadcast, not one of the app's four verbs. */}
          <Stack.Screen name="MatchHistory" component={MatchHistoryScreen} options={{ orientation: 'portrait' }} />
          <Stack.Screen name="Paywall" component={PaywallScreen} options={{ orientation: 'portrait' }} />
        </>
      ) : (
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{ orientation: 'portrait' }} />
          <Stack.Screen name="Register" component={RegisterScreen} options={{ orientation: 'portrait' }} />
        </>
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  splashLogo: { width: 120, height: 120, borderRadius: 28 },
  splashSpinner: { marginTop: 28 },
  goLiveSlot: { flex: 1 },
  // A fixed 56px circle, risen just above the bar edge. Explicit size matters:
  // without it the button sized itself from its content and rendered as a
  // stretched capsule that collided with the viewfinder's GO LIVE row.
  goLiveBtn: {
    position: 'absolute',
    alignSelf: 'center',
    top: -22,
    width: 56,
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 12,
  },
});
