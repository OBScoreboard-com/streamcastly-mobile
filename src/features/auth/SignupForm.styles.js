import {StyleSheet} from 'react-native';
import {type} from '../../theme/typography';

// Layout only — colours come from the theme at render time. Mirrors the
// onboarding signup step, which is the design reference for account creation.
export default StyleSheet.create({
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1.5,
    // Soft rectangle, matching Button. This was a 999 capsule directly above a
    // radius-14 primary CTA, so the two halves of one decision didn't read as
    // the same kind of control — and the house rule keeps pills for badges.
    borderRadius: 14,
    paddingVertical: 15,
    marginTop: 22,
  },
  googleLabel: type.buttonLg,
  orRow: {flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 16},
  orLine: {flex: 1, height: 1},
  orText: type.sub,
  formCol: {gap: 20},
  cta: {marginTop: 22},
  laterBtn: {marginTop: 6},
  dim: {opacity: 0.5},
});
