import {StyleSheet} from 'react-native';

// Layout only — colours come from the theme at render time. Mirrors the
// onboarding signup step, which is the design reference for account creation.
export default StyleSheet.create({
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingVertical: 15,
    marginTop: 22,
  },
  googleLabel: {fontSize: 16, fontWeight: '700'},
  orRow: {flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 16},
  orLine: {flex: 1, height: 1},
  orText: {fontSize: 13},
  formCol: {gap: 20},
  cta: {marginTop: 22},
  laterBtn: {marginTop: 6},
  dim: {opacity: 0.5},
});
