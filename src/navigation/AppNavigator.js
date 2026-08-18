import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Image, ActivityIndicator, InteractionManager, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import BlurTabBar from './BlurTabBar';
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
import WelcomeScreen from '../features/auth/WelcomeScreen';
import LoginScreen from '../features/auth/LoginScreen';
import RegisterScreen from '../features/auth/RegisterScreen';
import SettingsScreen from '../features/settings/SettingsScreen';
import MatchHistoryScreen from '../features/history/MatchHistoryScreen';
import AnalyticsScreen from '../features/history/AnalyticsScreen';
import TeamsScreen from '../features/teams/TeamsScreen';
import MediaScreen from '../features/media/MediaScreen';
import GoLiveScreen from '../features/streaming/GoLiveScreen';
import TeamEditorScreen from '../features/teams/TeamEditorScreen';
import PaywallScreen from '../features/billing/PaywallScreen';
import OnboardingScreen from '../features/onboarding/OnboardingScreen';
import { ensureOnboardingStream, consumeFunnelHandoff, resetFunnelRun } from '../features/onboarding/profile';
import { StartOnboardingProvider } from '../features/onboarding/OnboardingContext';
import { orientationOf, screenOrientation } from '../features/streaming/orientation';
import { useAuth } from '../features/auth/AuthContext';
import { useTheme } from '../theme/ThemeContext';
// The TAB BAR alone uses HugeIcons (the rest of the app stays on lucide via
// components/ui/icons.js). Deep imports, not the package barrel — the barrel
// is a single 6MB module carrying all ~4500 free icons, and Metro would ship
// every one of them for these five.
// NOTE: per-icon modules DEFAULT-export their glyph (module.exports = ...);
// a braced import here silently yields undefined and the bar renders blank.
import { HugeiconsIcon } from '@hugeicons/react-native';
import Video01Icon from '@hugeicons/core-free-icons/Video01Icon';
import UserMultiple02Icon from '@hugeicons/core-free-icons/UserMultiple02Icon';
import Image02Icon from '@hugeicons/core-free-icons/Image02Icon';
import Settings01Icon from '@hugeicons/core-free-icons/Settings01Icon';
import Camera01Icon from '@hugeicons/core-free-icons/Camera01Icon';
import { ONBOARDING_DONE_KEY } from '../utils/preferences';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();


const ONBOARDING_KEY = ONBOARDING_DONE_KEY;

// The bar's five glyphs come from HugeIcons' stroke-rounded set — softer
// joins and more generous counters than lucide at this size, which is what
// gives the bar its airier feel. The set is drawn on a 1.5 stroke, so focus
// steps to 2 (not lucide's 2.2 — that clogs these rounder forms).
//
// FOCUS is a weight change, not just a colour change: the active glyph takes a
// heavier stroke, the outline set's honest version of the outline→filled swap
// filled icon sets do. Colour alone left the active tab reading exactly like
// its neighbours at a glance — the eye finds weight before hue.
const TAB_GLYPHS = {
  // A stream, not a home screen: this tab lists saved broadcasts.
  Templates: Video01Icon,
  Teams: UserMultiple02Icon,
  Media: Image02Icon,
  Settings: Settings01Icon,
  // A camera, not the live-streaming waves it used to carry: the tab opens a
  // VIEWFINDER, and going live is a decision made on it rather than the thing
  // tapping it does. The route is still named GoLive — that name is wired
  // through navigation calls, focus effects and the post-signup handoff, and
  // renaming it would buy nothing.
  GoLive: Camera01Icon,
};

function tabIcon(routeName, color, size, focused) {
  const glyph = TAB_GLYPHS[routeName];
  if (!glyph) return null;
  return (
    <HugeiconsIcon
      icon={glyph}
      color={color}
      size={size ?? 24}
      strokeWidth={focused ? 2 : 1.5}
    />
  );
}

const renderTabBar = props => (
  <BlurTabBar {...props} renderIcon={tabIcon} />
);

// Bottom tabs: Streams, Teams, Camera, Media, Settings. History moved into
// Settings — it is a place you visit after a match, not one of the four things
// you do. The streaming flow and the editors live on the root stack so they
// push over the tab bar.
function MainTabs({ navigation }) {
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
      // The bar is a custom view: the navigator's own height + safe-area maths
      // cannot express a detached pill, and overriding it piecemeal is what put
      // the pill's bottom corners off the edge of the screen. Defined at module
      // scope so the bar is not remounted on every render.
      tabBar={renderTabBar}
      screenOptions={{ headerShown: false }}>
      {/* THREE TABS, NOT FIVE. Teams and Media were tabs and are now cards in
          the Streams tab's dashboard, because they are places you go, do one
          thing, and leave — the shape of a push, not of a mode. They live on
          the root stack instead (see below), which also gives them a back
          button they never had. What is left is the three surfaces an operator
          genuinely moves between while working. */}
      <Tab.Screen name="Templates" component={TemplatesScreen} options={{ title: 'Streams' }} />
      {/* The viewfinder, and the tab the app opens on. Presented as a plain tab
          like every other one: it used to be a raised accent circle, which made
          the bar carry two different kinds of control. */}
      <Tab.Screen
        name="GoLive"
        component={GoLiveScreen}
        options={{ title: 'Camera' }}
      />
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
  // Re-entry into the funnel — Welcome's "Get started", Login's "Create one".
  // Creating an account IS the funnel: it ends on the signup step and hands
  // the new account the stream it just built, so there is no separate sign-up
  // form to send people to. Kept as state here rather than as a route: see
  // OnboardingContext for why the funnel can't live inside the navigator.
  const [restarting, setRestarting] = useState(false);
  // Which logged-out screen to open on. Signing out lands on Welcome (the two
  // doors: Get started / Sign in); leaving the funnel by its "Log in" action
  // or its "Continue to sign in" ending lands straight on the form the user
  // just asked for. Reset while signed in, so the NEXT sign-out gets Welcome.
  const [authEntry, setAuthEntry] = useState('Welcome');
  // Which screen opened the funnel, so backing out of it lands back there.
  const [funnelOrigin, setFunnelOrigin] = useState('Welcome');
  useEffect(() => {
    if (user) setAuthEntry('Welcome');
  }, [user]);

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
    setRestarting(false);
    setOnboarded(true);
    // Both ways out of the funnel while signed out — the "Log in" action and
    // the success step's "Continue to sign in" — mean the form, not Welcome.
    // Guarded on `user` rather than left to the effect above: a funnel that
    // created an account flipped `user` back at its signup step, so the effect
    // has already run and would not fire again to undo this.
    if (!user) setAuthEntry('Login');
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, '1');
    } catch { }
  };

  // Awaited BEFORE the funnel mounts: the reset is a read-modify-write of the
  // stored profile, and the funnel starts writing to that same key as the user
  // moves through it. `origin` is the screen that opened it, so backing out
  // returns to the button that was pressed rather than to a fixed screen.
  const startOnboarding = useCallback(async (origin = 'Welcome') => {
    await resetFunnelRun();
    setFunnelOrigin(origin);
    setRestarting(true);
  }, []);

  const cancelOnboarding = useCallback(() => {
    setRestarting(false);
    setAuthEntry(funnelOrigin);
  }, [funnelOrigin]);

  if (initializing || onboarded === null) {
    return <Splash />;
  }

  // First launch, or a re-entry from Welcome / Login. Either way the funnel
  // renders above the navigator so signing up inside it (which swaps the auth
  // stack) doesn't tear it down before its closing steps.
  if (!onboarded || restarting) {
    return (
      <OnboardingScreen
        onDone={completeOnboarding}
        // Only a re-entry has somewhere to go back to; on first launch the
        // funnel is the app's front door.
        onCancel={restarting ? cancelOnboarding : undefined}
      />
    );
  }

  return (
    <StartOnboardingProvider value={startOnboarding}>
      {/* Keyed so the stack REMOUNTS when the branch changes: react-navigation
          freezes `initialRouteName` in the router it builds on first mount
          (useLazyValue), so a later change to it is ignored — a stack that
          first mounted at Login would keep landing sign-outs there. */}
      <Stack.Navigator
        key={user ? 'app' : authEntry}
        initialRouteName={user ? undefined : authEntry}
        screenOptions={{ headerShown: false, orientation: 'portrait' }}>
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
            {/* Reached from the Streams tab's summary line — the rest of the
                dashboard, which is too much to sit above the stream list. */}
            <Stack.Screen name="Analytics" component={AnalyticsScreen} options={{ orientation: 'portrait' }} />
            {/* Former tabs, now pushed from the Streams dashboard. */}
            <Stack.Screen name="Teams" component={TeamsScreen} options={{ orientation: 'portrait' }} />
            <Stack.Screen name="Media" component={MediaScreen} options={{ orientation: 'portrait' }} />
            <Stack.Screen name="TeamEditor" component={TeamEditorScreen} options={{ orientation: 'portrait' }} />
            {/* No longer a tab — reached from Settings. Match history is where
                you go after a broadcast, not one of the app's four verbs. */}
            <Stack.Screen name="MatchHistory" component={MatchHistoryScreen} options={{ orientation: 'portrait' }} />
            <Stack.Screen name="Paywall" component={PaywallScreen} options={{ orientation: 'portrait' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ orientation: 'portrait' }} />
            <Stack.Screen name="Login" component={LoginScreen} options={{ orientation: 'portrait' }} />
            {/* The plain sign-up form. No longer the destination of Login's
                "Create one" — that runs the onboarding funnel, which ends on this
                same SignupForm with a stream already built — but kept as a direct
                route for any path that wants account creation without the funnel. */}
            <Stack.Screen name="Register" component={RegisterScreen} options={{ orientation: 'portrait' }} />
          </>
        )}
      </Stack.Navigator>
    </StartOnboardingProvider>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  splashLogo: { width: 120, height: 120, borderRadius: 28 },
  splashSpinner: { marginTop: 28 },
});
