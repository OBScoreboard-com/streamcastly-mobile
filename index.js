/**
 * @format
 */

// Must come first: patches StyleSheet.create so every text style picks up the
// app's typefaces. Any module that builds styles at import time (i.e. every
// *.styles.js) has to be evaluated after this.
import './src/theme/fonts';

import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);
