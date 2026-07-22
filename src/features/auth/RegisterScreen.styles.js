import {StyleSheet} from 'react-native';

// Layout-only styles for RegisterScreen — see LoginScreen.styles.js for
// the colour-token convention.
export default StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  form: {width: '100%', maxWidth: 420},
  brandWrap: {alignItems: 'center', marginBottom: 24},
  brandLogo: {
    width: 96,
    height: 96,
    borderRadius: 24,
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: {width: 0, height: 12},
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
    marginBottom: 28,
    textAlign: 'center',
  },
  confirmCard: {
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: 'center',
    marginTop: 6,
  },
  confirmIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  confirmBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 12,
  },
  confirmEmail: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  field: {marginBottom: 14},
  errorText: {fontSize: 13, marginTop: 2, marginBottom: 6, textAlign: 'center'},
  cta: {marginTop: 18, width: '100%'},
  legal: {
    fontSize: 11.5,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 16,
    paddingHorizontal: 16,
  },
  linkBtn: {marginTop: 26, alignItems: 'center'},
  linkText: {fontSize: 13.5},
  linkStrong: {fontWeight: '700'},
});
