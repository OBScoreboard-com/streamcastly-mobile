import {StyleSheet} from 'react-native';

// Layout-only styles for LoginScreen. Colours come from the active theme
// at render time — don't add hex values here; if a new colour is needed,
// add a token to ThemeContext instead.
export default StyleSheet.create({
  root: {flex: 1},
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  form: {width: '100%', maxWidth: 440},
  brandWrap: {alignItems: 'center', marginBottom: 24},
  brandLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 3,
    marginTop: 10,
  },
  heading: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subhead: {
    fontSize: 14,
    marginTop: 6,
    marginBottom: 28,
    textAlign: 'center',
  },
  field: {marginBottom: 12},
  errorText: {fontSize: 13, marginTop: 4, marginBottom: 4, textAlign: 'center'},
  cta: {marginTop: 12, width: '100%'},
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  dividerLine: {flex: 1, height: 1},
  dividerText: {marginHorizontal: 12, fontSize: 12, letterSpacing: 0.5},
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 13,
    gap: 10,
  },
  googleLabel: {fontSize: 14, fontWeight: '600'},
  disabled: {opacity: 0.5},
  linkBtn: {marginTop: 24, alignItems: 'center'},
  linkText: {fontSize: 13},
});
