import {StyleSheet} from 'react-native';
import {type} from '../../../theme/typography';

// Fixed viewfinder dark, like GoLiveScreen's own styles — this grid rides on a
// blurred camera feed, not on a themed surface.
export default StyleSheet.create({
  list: {flex: 1},
  content: {paddingBottom: 20, gap: 12},
  head: {gap: 10, paddingBottom: 2},

  // Category chips. Local rather than the ui/Chip primitive: a themed chip on a
  // light palette would render a pale pill over a camera image. Quiet fill,
  // no border — the grid is the page, the tabs should not compete with it.
  tabs: {gap: 6, paddingRight: 16},
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  tabOn: {backgroundColor: 'rgba(255,255,255,0.12)'},
  tabText: {...type.caption, color: '#8A97A5'},
  tabTextOn: {color: '#F5F8FB'},

  row: {flexDirection: 'row', gap: 12},
  spacer: {flex: 1},

  sectionHeader: {flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6},
  sectionLabel: {...type.status, color: '#8A97A5'},
  sectionCount: {...type.caption, color: '#61707F', fontWeight: '600'},

  empty: {...type.sub, color: '#8A97A5', paddingVertical: 30, textAlign: 'center'},
});
