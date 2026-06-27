/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { configureGlobalFonts } from './src/theme/fonts';

// Inject global font family defaultProps for React Native Text/TextInput
configureGlobalFonts();

AppRegistry.registerComponent(appName, () => App);
