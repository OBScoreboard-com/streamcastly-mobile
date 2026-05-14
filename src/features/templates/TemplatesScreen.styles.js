import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  list: {paddingHorizontal: 20, paddingBottom: 40, gap: 12},
  card: {padding: 0, overflow: 'hidden'},
  cardBody: {padding: 16},
  cardHeader: {flexDirection: 'row', alignItems: 'center', marginBottom: 6},
  dot: {width: 10, height: 10, borderRadius: 5, marginRight: 8},
  cardName: {fontSize: 15, fontWeight: '700', flex: 1},
  teamsRow: {flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 8},
  logoThumb: {width: 20, height: 20, borderRadius: 4},
  cardMeta: {fontSize: 13},
  cardSub: {fontSize: 12},
  cardActions: {flexDirection: 'row', borderTopWidth: 1},
  actionBtn: {flex: 1, paddingVertical: 10, alignItems: 'center'},
  deleteBtn: {borderLeftWidth: 1},
  actionText: {fontSize: 13, fontWeight: '600'},
  quickBtn: {paddingVertical: 14, alignItems: 'center', marginTop: 8},
  quickBtnText: {fontSize: 12, fontWeight: '600', letterSpacing: 1},
  emptyActions: {marginTop: 8, gap: 10, alignItems: 'center'},
});
