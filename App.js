import React, {useEffect} from 'react';
import {NavigationContainer, useNavigationContainerRef} from '@react-navigation/native';
import * as Clarity from '@microsoft/react-native-clarity';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {BottomSheetModalProvider} from '@gorhom/bottom-sheet';
import AppNavigator from './src/navigation/AppNavigator';
import {AuthProvider} from './src/features/auth/AuthContext';
import {SubscriptionProvider} from './src/features/billing/SubscriptionContext';
import {ThemeProvider} from './src/theme/ThemeContext';
import {DialogProvider} from './src/components/ui';
import {lockOrientation} from './src/features/streaming/StreamingBridge';

const rootStyle = {flex: 1};

export default function App() {
  const navigationRef = useNavigationContainerRef();

  // Microsoft Clarity session analytics.
  useEffect(() => {
    Clarity.initialize('xcg104eaqc', {
      logLevel: Clarity.LogLevel.None, // Use LogLevel.Verbose while testing to debug initialization issues.
    });
  }, []);

  // Return the app to portrait when LEAVING a live screen. That is this
  // listener's ONLY job now.
  //
  // Entering is owned by the live screen itself: StreamScreen locks its own
  // orientation AFTER its push transition ends (see the orientation-lock
  // effect there for the three measured failures that ordering avoids —
  // notably that a screen pushed into an already-rotated world gets portrait
  // layout dimensions from Fabric). Locking landscape from here fired
  // mid-transition and must not come back.
  const handleStateChange = () => {
    const currentRoute = navigationRef.getCurrentRoute();
    if (!currentRoute) return;
    const {name} = currentRoute;
    if (name === 'StreamPreview' || name === 'Stream') return;
    lockOrientation('portrait');
  };

  return (
    <GestureHandlerRootView style={rootStyle}>
      <SafeAreaProvider>
        <ThemeProvider>
          <DialogProvider>
            <AuthProvider>
              <SubscriptionProvider>
                <BottomSheetModalProvider>
                  <NavigationContainer ref={navigationRef} onStateChange={handleStateChange}>
                    <AppNavigator />
                  </NavigationContainer>
                </BottomSheetModalProvider>
              </SubscriptionProvider>
            </AuthProvider>
          </DialogProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
