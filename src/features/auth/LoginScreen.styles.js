import {StyleSheet} from 'react-native';

// Layout-only styles for LoginScreen. Colours come from the active theme
// at render time — don't add hex values here; if a new colour is needed,
// add a token to ThemeContext instead.
export default StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  form: {width: '100%', maxWidth: 420},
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
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  subhead: {
    fontSize: 14.5,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 30,
    textAlign: 'center',
  },
  field: {marginBottom: 14},
  errorText: {fontSize: 13, marginTop: 2, marginBottom: 6, textAlign: 'center'},
  cta: {marginTop: 18, width: '100%'},
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 22,
  },
  dividerLine: {flex: 1, height: 1},
  dividerText: {
    marginHorizontal: 14,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 15,
    gap: 10,
  },
  googleLabel: {fontSize: 14.5, fontWeight: '600'},
  disabled: {opacity: 0.5},
  linkBtn: {marginTop: 26, alignItems: 'center'},
  linkText: {fontSize: 13.5},
  linkStrong: {fontWeight: '700'},
});
