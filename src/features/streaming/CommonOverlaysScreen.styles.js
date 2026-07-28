import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  scrollContent: {padding: 16, paddingBottom: 24, gap: 12},

  preview: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },

  card: {gap: 0},
  cardHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  cardTitleWrap: {flex: 1},
  cardTitle: {fontSize: 15, fontWeight: '700'},
  cardBehaviour: {fontSize: 11, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.3},
  cardBody: {marginTop: 12, gap: 8},
  themeRow: {marginTop: 4, marginBottom: 4},
  field: {gap: 4},
  multiline: {minHeight: 76, textAlignVertical: 'top'},

  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
  },
  nextBtn: {alignSelf: 'stretch'},
});
