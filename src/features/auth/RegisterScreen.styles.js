import {StyleSheet} from 'react-native';

// Layout-only styles for RegisterScreen — see LoginScreen.styles.js for
// the colour-token convention.
export default StyleSheet.create({
  root: {flex: 1},
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBtn: {alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 4},
  backText: {fontSize: 14, fontWeight: '600'},
  form: {width: '100%', maxWidth: 440, marginTop: 8},
  brandWrap: {alignItems: 'center', marginBottom: 20},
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
    marginBottom: 24,
    textAlign: 'center',
  },
  field: {marginBottom: 12},
  errorText: {fontSize: 13, marginTop: 4, marginBottom: 4, textAlign: 'center'},
  cta: {marginTop: 12, width: '100%'},
  legal: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 14,
    paddingHorizontal: 16,
  },
  linkBtn: {marginTop: 24, alignItems: 'center'},
  linkText: {fontSize: 13},
});
