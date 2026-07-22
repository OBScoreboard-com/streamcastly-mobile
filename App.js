import React, {useEffect} from 'react';
import {NavigationContainer, useNavigationContainerRef} from '@react-navigation/native';
import * as Clarity from '@microsoft/react-native-clarity';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import {AuthProvider} from './src/features/auth/AuthContext';
import {SubscriptionProvider} from './src/features/billing/SubscriptionContext';
import {ThemeProvider} from './src/theme/ThemeContext';
import {DialogProvider} from './src/components/ui';
import {lockOrientation} from './src/features/streaming/StreamingBridge';

export default function App() {
  const navigationRef = useNavigationContainerRef();

  // Microsoft Clarity session analytics.
  useEffect(() => {
    Clarity.initialize('xcg104eaqc', {
      logLevel: Clarity.LogLevel.None, // Use LogLevel.Verbose while testing to debug initialization issues.
    });
  }, []);

  const handleStateChange = () => {
    const currentRoute = navigationRef.getCurrentRoute();
    if (currentRoute) {
      const name = currentRoute.name;
      if (name === 'StreamPreview' || name === 'Stream') {
        lockOrientation('landscape');
      } else {
        lockOrientation('portrait');
      }
    }
  };

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DialogProvider>
          <AuthProvider>
            <SubscriptionProvider>
              <NavigationContainer ref={navigationRef} onStateChange={handleStateChange}>
                <AppNavigator />
              </NavigationContainer>
            </SubscriptionProvider>
          </AuthProvider>
        </DialogProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
