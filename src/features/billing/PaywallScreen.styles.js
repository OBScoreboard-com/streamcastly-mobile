import {StyleSheet} from 'react-native';

// Layout only — colours come from the theme at render time.
export default StyleSheet.create({
  scroll: {padding: 16, paddingBottom: 32},
  card: {marginBottom: 14},
  notice: {fontSize: 13.5, lineHeight: 20},

  billToggle: {
    flexDirection: 'row',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 999,
    padding: 4,
    marginBottom: 16,
  },
  billBtn: {borderRadius: 999, paddingVertical: 9, paddingHorizontal: 20},
  billText: {fontSize: 14, fontWeight: '700'},
  saveTag: {fontSize: 11, fontWeight: '800'},

  currentCard: {borderWidth: 1.5},
  planHead: {flexDirection: 'row', alignItems: 'flex-start', gap: 12},
  planNameRow: {flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap'},
  recBadge: {borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9},
  recBadgeText: {fontSize: 10, fontWeight: '800', letterSpacing: 0.6},
  planTitleWrap: {flex: 1},
  planName: {fontSize: 18, fontWeight: '800'},
  planDesc: {fontSize: 13, marginTop: 2},
  planPrice: {fontSize: 17, fontWeight: '800', letterSpacing: -0.3},
  feats: {marginTop: 14, marginBottom: 14, paddingTop: 12, borderTopWidth: 1, gap: 8},
  featRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  featText: {flex: 1, fontSize: 13.5, lineHeight: 19},

  restoreBtn: {marginTop: 4},
  fineprint: {fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 10},
  linksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
  },
  link: {fontSize: 12.5, fontWeight: '600', textDecorationLine: 'underline'},
  linkDot: {fontSize: 12.5},
  refreshBtn: {marginTop: 8},
});
