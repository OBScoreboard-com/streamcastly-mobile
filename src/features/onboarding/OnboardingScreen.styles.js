import {StyleSheet} from 'react-native';

// Layout-only — vibrant onboarding colours are applied inline from the `C`
// palette in OnboardingScreen.js (this surface is theme-independent).
export default StyleSheet.create({
  root: {flex: 1},
  flex: {flex: 1},

  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 20,
    minHeight: 36,
  },
  skipBtn: {paddingVertical: 6, paddingHorizontal: 8},
  skipText: {fontSize: 14, fontWeight: '600'},

  slide: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32},
  slideInner: {alignItems: 'center', width: '100%', maxWidth: 420},

  // Hero icon — themed circle, same language as the rest of the app.
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginBottom: 28,
    shadowOpacity: 0.5,
    shadowRadius: 22,
    shadowOffset: {width: 0, height: 0},
    elevation: 6,
  },
  brandLogo: {
    width: 118,
    height: 118,
    borderRadius: 28,
    marginBottom: 30,
    shadowOpacity: 0.6,
    shadowRadius: 28,
    shadowOffset: {width: 0, height: 12},
    elevation: 16,
  },

  title: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 12,
  },

  // "Stream anywhere" platform glyph row (each chip softly glows)
  glyphRow: {flexDirection: 'row', gap: 16, marginTop: 30, alignItems: 'center'},
  glyphChip: {
    width: 50,
    height: 50,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: {width: 0, height: 4},
    elevation: 4,
  },

  // How-it-works steps (glass card)
  stepsCard: {
    width: '100%',
    marginTop: 28,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
  },
  stepDivider: {height: 1, marginLeft: 48},
  stepRow: {flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15},
  stepNum: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {fontSize: 15, fontWeight: '800'},
  stepText: {flex: 1},
  stepTitle: {fontSize: 15, fontWeight: '700'},
  stepSub: {fontSize: 13, marginTop: 2},

  // Permission rows (glass cards)
  permList: {width: '100%', marginTop: 28, gap: 12},
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  permIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permText: {flex: 1},
  permTitle: {fontSize: 14.5, fontWeight: '700'},
  permSub: {fontSize: 12.5, marginTop: 2},
  permStatus: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  permHint: {fontSize: 12.5, textAlign: 'center', marginTop: 16, lineHeight: 18},

  // Footer (pill progress + CTA)
  footer: {paddingHorizontal: 24, paddingTop: 8},
  dots: {flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginBottom: 20},
  dot: {height: 8, borderRadius: 4},
  cta: {width: '100%'},
  laterBtn: {alignItems: 'center', paddingVertical: 14, marginTop: 4},
  laterText: {fontSize: 14, fontWeight: '600'},
});
