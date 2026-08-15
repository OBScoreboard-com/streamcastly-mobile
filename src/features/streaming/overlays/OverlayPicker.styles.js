import {StyleSheet} from 'react-native';
import {type} from '../../../theme/typography';

// Fixed viewfinder dark, like GoLiveScreen's own styles — this grid rides on a
// blurred camera feed, not on a themed surface.
export default StyleSheet.create({
  list: {flex: 1},
  content: {paddingBottom: 20, gap: 12},
  head: {gap: 10, paddingBottom: 2},

  // Category chips. Local rather than the ui/Chip primitive for the same reason
  // the rest of this screen is unthemed: a themed chip on a light palette would
  // render a pale pill over a camera image.
  tabs: {gap: 8, paddingRight: 16},
  tab: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  tabOn: {backgroundColor: 'rgba(28,126,214,0.24)', borderColor: '#4DABF7'},
  tabText: {...type.caption, color: '#C5CFD9', fontWeight: '700'},
  tabTextOn: {color: '#F5F8FB'},

  row: {flexDirection: 'row', gap: 12},
  spacer: {flex: 1},

  sectionHeader: {flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6},
  sectionLabel: {...type.status, color: '#8A97A5'},
  sectionCount: {...type.caption, color: '#61707F', fontWeight: '600'},

  empty: {...type.sub, color: '#8A97A5', paddingVertical: 30, textAlign: 'center'},
});
