import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  loadingWrap: {flex: 1, justifyContent: 'center'},
  list: {paddingHorizontal: 20, paddingTop: 4, paddingBottom: 44, gap: 12},
  card: {
    flexDirection: 'row',
    overflow: 'hidden',
    padding: 0,
  },
  rail: {position: 'absolute', left: 0, top: 0, bottom: 0, width: 4},
  cardBody: {flex: 1, paddingVertical: 14, paddingLeft: 20, paddingRight: 14},
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerLeft: {flexDirection: 'row', alignItems: 'center', gap: 8},
  sportBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  sportText: {fontSize: 10, fontWeight: '800', letterSpacing: 1.5},
  date: {fontSize: 12},
  teams: {fontSize: 16, fontWeight: '800', letterSpacing: -0.3, marginBottom: 10},
  metaRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  pillText: {fontSize: 11, fontWeight: '600', letterSpacing: 0.2},
  winnerRow: {flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10},
  winnerDot: {width: 7, height: 7, borderRadius: 4},
  winner: {fontSize: 12.5, fontWeight: '700'},
  watchLink: {flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10},
  watchText: {fontSize: 13, fontWeight: '700'},
  deleteBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderLeftWidth: 1,
  },
});
