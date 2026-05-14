import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  list: {paddingHorizontal: 20, paddingBottom: 40, gap: 10},
  card: {
    flexDirection: 'row',
    overflow: 'hidden',
    padding: 0,
  },
  cardBody: {flex: 1, padding: 14},
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sportBadge: {fontSize: 10, fontWeight: '800', letterSpacing: 1.5},
  date: {fontSize: 12},
  teams: {fontSize: 15, fontWeight: '700', marginBottom: 4},
  meta: {fontSize: 12, marginBottom: 4},
  winner: {fontSize: 12, fontWeight: '600'},
  deleteBtn: {
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderLeftWidth: 1,
  },
  deleteText: {fontSize: 13, fontWeight: '700'},
});
