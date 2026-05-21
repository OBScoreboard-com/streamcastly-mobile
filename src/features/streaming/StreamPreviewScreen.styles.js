import {StyleSheet} from 'react-native';

// Preview screen mirrors StreamScreen's dark, untheme'd look — a glowing
// phone makes for poor live video, so this screen is intentionally not
// theme-aware.
export default StyleSheet.create({
  root: {flex: 1, backgroundColor: '#000'},

  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
    zIndex: 10,
  },
  title: {color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 2},
  iconBtn: {
    minWidth: 80,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
  },
  iconBtnText: {color: '#fff', fontSize: 13, fontWeight: '600'},

  overlayAnchor: {
    position: 'absolute',
    zIndex: 5,
  },

  controlPanel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingTop: 12,
    gap: 10,
  },
  controlLabel: {
    color: '#888',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  positionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  positionCell: {
    width: 84,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
  },
  positionCellActive: {
    backgroundColor: '#1565C0',
    borderColor: '#1565C0',
  },
  positionCellText: {color: '#bbb', fontSize: 12, fontWeight: '600'},
  positionCellTextActive: {color: '#fff'},

  goLiveBtn: {
    backgroundColor: '#D32F2F',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  goLiveBtnBusy: {opacity: 0.7},
  goLiveBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 2,
  },
});
