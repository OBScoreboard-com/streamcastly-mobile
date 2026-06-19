import React from 'react';
import {NavigationContainer, useNavigationContainerRef} from '@react-navigation/native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import {AuthProvider} from './src/features/auth/AuthContext';
import {ThemeProvider} from './src/theme/ThemeContext';
import {DialogProvider} from './src/components/ui';
import {lockOrientation} from './src/features/streaming/StreamingBridge';

export default function App() {
  const navigationRef = useNavigationContainerRef();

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
            <NavigationContainer ref={navigationRef} onStateChange={handleStateChange}>
              <AppNavigator />
            </NavigationContainer>
          </AuthProvider>
        </DialogProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
