import React from 'react';
import {View, ActivityIndicator, StyleSheet} from 'react-native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import TemplatesScreen from '../features/templates/TemplatesScreen';
import TemplateEditorScreen from '../features/templates/TemplateEditorScreen';
import StreamSetupScreen from '../features/streaming/StreamSetupScreen';
import StreamScreen from '../features/streaming/StreamScreen';
import LoginScreen from '../features/auth/LoginScreen';
import RegisterScreen from '../features/auth/RegisterScreen';
import SettingsScreen from '../features/settings/SettingsScreen';
import MatchHistoryScreen from '../features/history/MatchHistoryScreen';
import {useAuth} from '../features/auth/AuthContext';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const {user, initializing} = useAuth();

  if (initializing) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color="#D32F2F" />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{headerShown: false, orientation: 'landscape'}}>
      {user ? (
        <>
          <Stack.Screen name="Templates" component={TemplatesScreen} />
          <Stack.Screen name="TemplateEditor" component={TemplateEditorScreen} />
          <Stack.Screen name="StreamSetup" component={StreamSetupScreen} />
          <Stack.Screen name="Stream" component={StreamScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="MatchHistory" component={MatchHistoryScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  splash: {flex: 1, backgroundColor: '#0A0A0A', justifyContent: 'center', alignItems: 'center'},
});
