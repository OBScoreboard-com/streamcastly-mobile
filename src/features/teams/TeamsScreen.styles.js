import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  loadingWrap: {flex: 1, justifyContent: 'center'},
  searchWrap: {paddingHorizontal: 20, paddingBottom: 8},
  list: {paddingHorizontal: 20, paddingTop: 4, paddingBottom: 44, gap: 12},
  noMatch: {textAlign: 'center', marginTop: 24, fontSize: 13.5},
  emptyActions: {marginTop: 8, alignSelf: 'stretch', paddingHorizontal: 8},

  card: {overflow: 'hidden'},
  cardBody: {flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14},
  crest: {width: 44, height: 44, borderRadius: 12, resizeMode: 'cover'},
  crestMono: {alignItems: 'center', justifyContent: 'center', borderWidth: 1},
  crestInitial: {fontSize: 18, fontWeight: '800'},
  info: {flex: 1},
  name: {fontSize: 16, fontWeight: '800', letterSpacing: -0.3},
  nickname: {fontSize: 13, marginTop: 2},
  sportPill: {paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7, borderWidth: 1},
  sportText: {fontSize: 10, fontWeight: '800', letterSpacing: 1},

  actions: {flexDirection: 'row', borderTopWidth: 1},
  actionBtn: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnDivider: {borderLeftWidth: 1},
});
