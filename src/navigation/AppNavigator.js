import React, {useEffect, useState} from 'react';
import {View, Image, ActivityIndicator, StyleSheet} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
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
import TeamEditorScreen from '../features/teams/TeamEditorScreen';
import PaywallScreen from '../features/billing/PaywallScreen';
import OnboardingScreen from '../features/onboarding/OnboardingScreen';
import {useAuth} from '../features/auth/AuthContext';
import {useTheme} from '../theme/ThemeContext';
import {HomeIcon, TeamsIcon, HistoryIcon, SettingsIcon, ImageIcon} from '../components/ui';
import {ONBOARDING_DONE_KEY} from '../utils/preferences';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const ONBOARDING_KEY = ONBOARDING_DONE_KEY;

function tabIcon(routeName, color, size) {
  const props = {color, size: size ?? 23, strokeWidth: 2};
  switch (routeName) {
    case 'Templates':
      return <HomeIcon {...props} />;
    case 'Teams':
      return <TeamsIcon {...props} />;
    case 'Media':
      return <ImageIcon {...props} />;
    case 'MatchHistory':
      return <HistoryIcon {...props} />;
    case 'Settings':
      return <SettingsIcon {...props} />;
    default:
      return null;
  }
}

// Bottom tabs: Home (Templates), Teams, History, Settings. The streaming flow
// and the editors live on the root stack so they push over the tab bar.
function MainTabs() {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({route}) => ({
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
          height: 64 + insets.bottom,
          paddingTop: 12,
          paddingBottom: insets.bottom + 8,
          shadowColor: t.shadow,
          shadowOffset: {width: 0, height: -4},
          shadowOpacity: 0.22,
          shadowRadius: 14,
          elevation: 20,
        },
        tabBarItemStyle: {paddingTop: 2},
        tabBarLabelStyle: {fontSize: 11, fontWeight: '600'},
        tabBarIcon: ({color, size}) => tabIcon(route.name, color, size),
      })}>
      <Tab.Screen name="Templates" component={TemplatesScreen} options={{title: 'Home'}} />
      <Tab.Screen name="Teams" component={TeamsScreen} options={{title: 'Teams'}} />
      <Tab.Screen name="Media" component={MediaScreen} options={{title: 'Media'}} />
      <Tab.Screen name="MatchHistory" component={MatchHistoryScreen} options={{title: 'History'}} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{title: 'Settings'}} />
    </Tab.Navigator>
  );
}

// Themed launch/splash — matches the dark-forward default so there's no white
// flash on cold start.
function Splash() {
  const {palette: t} = useTheme();
  return (
    <View style={[styles.splash, {backgroundColor: t.bg}]}>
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
  const {user, initializing} = useAuth();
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
    } catch {}
  };

  if (initializing || onboarded === null) {
    return <Splash />;
  }

  if (!onboarded) {
    return <OnboardingScreen onDone={completeOnboarding} />;
  }

  return (
    <Stack.Navigator screenOptions={{headerShown: false, orientation: 'portrait'}}>
      {user ? (
        <>
          <Stack.Screen name="MainTabs" component={MainTabs} options={{orientation: 'portrait'}} />
          <Stack.Screen name="TemplateEditor" component={TemplateEditorScreen} options={{orientation: 'portrait'}} />
          <Stack.Screen name="StreamDetail" component={StreamDetailScreen} options={{orientation: 'portrait'}} />
          <Stack.Screen name="StreamType" component={StreamTypeScreen} options={{orientation: 'portrait'}} />
          <Stack.Screen name="StreamSetup" component={StreamSetupScreen} options={{orientation: 'portrait'}} />
          <Stack.Screen name="CommonOverlays" component={CommonOverlaysScreen} options={{orientation: 'portrait'}} />
          <Stack.Screen name="StreamDestinations" component={StreamDestinationsScreen} options={{orientation: 'portrait'}} />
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
          <Stack.Screen
            name="Stream"
            component={StreamScreen}
            options={{orientation: 'landscape', gestureEnabled: false}}
          />
          <Stack.Screen name="TeamEditor" component={TeamEditorScreen} options={{orientation: 'portrait'}} />
          <Stack.Screen name="Paywall" component={PaywallScreen} options={{orientation: 'portrait'}} />
        </>
      ) : (
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{orientation: 'portrait'}} />
          <Stack.Screen name="Register" component={RegisterScreen} options={{orientation: 'portrait'}} />
        </>
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  splash: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  splashLogo: {width: 120, height: 120, borderRadius: 28},
  splashSpinner: {marginTop: 28},
});
