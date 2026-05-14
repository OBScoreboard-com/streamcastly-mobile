import {StyleSheet} from 'react-native';

// Layout-only styles for LoginScreen. Colours come from the active theme
// via the UI primitives (Card, TextField, Button) — don't add hex values
// here; if a new colour is needed, add a token to ThemeContext instead.
export default StyleSheet.create({
  root: {flex: 1},
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 24,
  },
  card: {width: '100%', maxWidth: 480},
  brand: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 16,
    textAlign: 'center',
  },
  field: {marginBottom: 10},
  divider: {flexDirection: 'row', alignItems: 'center', marginVertical: 14},
  dividerLine: {flex: 1, height: 1},
  dividerText: {marginHorizontal: 10, fontSize: 12},
  errorText: {fontSize: 13, marginBottom: 8, textAlign: 'center'},
  linkBtn: {marginTop: 16, alignItems: 'center'},
  linkText: {fontSize: 13},
});
