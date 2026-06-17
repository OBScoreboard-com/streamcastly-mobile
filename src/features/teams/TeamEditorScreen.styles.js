import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  loadingWrap: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  content: {padding: 16, paddingTop: 14, paddingBottom: 44},
  cardGroup: {gap: 18},

  crestRow: {flexDirection: 'row', alignItems: 'center', gap: 14},
  crest: {
    width: 72,
    height: 72,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  crestImg: {width: '100%', height: '100%', resizeMode: 'contain'},
  crestPlaceholder: {fontSize: 11},
  crestActions: {flex: 1, gap: 8},
});
