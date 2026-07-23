import {StyleSheet} from 'react-native';

// Layout only — colours come from the theme at render time. The paywall design
// itself lives in the RevenueCat dashboard; only the unconfigured-billing
// fallback needs local styling.
export default StyleSheet.create({
  paywallFill: {flex: 1},
  card: {margin: 16},
  notice: {fontSize: 13.5, lineHeight: 20},
});
