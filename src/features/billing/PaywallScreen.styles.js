import {StyleSheet} from 'react-native';

// Layout only — colours come from the theme at render time.
export default StyleSheet.create({
  card: {margin: 16},
  notice: {fontSize: 13.5, lineHeight: 20},
  retry: {marginTop: 14},
  loadingWrap: {flex: 1, alignItems: 'center', justifyContent: 'center'},

  list: {paddingHorizontal: 16, paddingBottom: 32, gap: 14},
  lead: {fontSize: 14, lineHeight: 20, marginTop: 4},
  periods: {marginBottom: 2},

  planCard: {gap: 14},
  planTop: {flexDirection: 'row', alignItems: 'flex-start', gap: 12},
  planText: {flex: 1, gap: 2},
  planName: {fontSize: 19, fontWeight: '800', letterSpacing: -0.3},
  planPrice: {fontSize: 14},
  currentPill: {paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999},
  currentText: {fontSize: 10, fontWeight: '800', letterSpacing: 0.8},

  features: {gap: 8},
  featureRow: {flexDirection: 'row', alignItems: 'center', gap: 9},
  featureText: {flex: 1, fontSize: 13.5, lineHeight: 19},

  buy: {marginTop: 2},
  legal: {fontSize: 11.5, lineHeight: 17, marginTop: 4},
});
