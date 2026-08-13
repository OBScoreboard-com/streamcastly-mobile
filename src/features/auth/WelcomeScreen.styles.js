import {StyleSheet} from 'react-native';

// Layout-only styles for WelcomeScreen — see LoginScreen.styles.js for the
// colour-token convention. The brand and type values deliberately match
// LoginScreen's so the logo doesn't jump when you tap Sign in.
export default StyleSheet.create({
  root: {flex: 1},
  content: {flex: 1, alignItems: 'center'},
  // The hero takes the free space and centres in it; the actions sit at the
  // bottom where a landing screen's are reached for.
  hero: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    justifyContent: 'center',
  },
  brandWrap: {alignItems: 'center', marginBottom: 26},
  brandLogo: {
    width: 104,
    height: 104,
    borderRadius: 26,
    shadowOpacity: 0.5,
    shadowRadius: 26,
    shadowOffset: {width: 0, height: 14},
    elevation: 16,
  },
  heading: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  subhead: {
    fontSize: 15,
    lineHeight: 20,
    marginTop: 8,
    textAlign: 'center',
  },
  actions: {width: '100%', maxWidth: 420, gap: 12},
  cta: {width: '100%'},
});
