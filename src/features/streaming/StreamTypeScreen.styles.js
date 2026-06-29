import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  scrollContent: {padding: 16, paddingBottom: 24, gap: 12},

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: {width: 0, height: 6},
    elevation: 3,
  },
  cardActive: {
    borderWidth: 2,
    shadowOpacity: 0.38,
    shadowRadius: 16,
    shadowOffset: {width: 0, height: 8},
    elevation: 8,
  },
  cardBody: {flex: 1},
  cardTitle: {fontSize: 17, fontWeight: '800'},
  cardSub: {fontSize: 13, marginTop: 4, lineHeight: 18},
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  sportSection: {marginTop: 8, gap: 6},
  sportRow: {marginTop: 4},

  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
  },
  nextBtn: {alignSelf: 'stretch'},
});
