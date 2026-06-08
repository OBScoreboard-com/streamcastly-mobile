import {StyleSheet} from 'react-native';

export default StyleSheet.create({
  scrollContent: {padding: 16, paddingBottom: 24, gap: 12},

  // Each overlay tile is a card with a header strip (name + selection state)
  // and a grass-textured area below where the actual scoreboard component
  // renders, mirroring how it'll look composited on the live court feed.
  tile: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  tileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  dot: {width: 10, height: 10, borderRadius: 5},
  tileName: {flex: 1, fontSize: 14, fontWeight: '700'},
  // Selected indicator: a filled primary circle with a tick.
  check: {width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center'},
  checkMark: {fontSize: 13, fontWeight: '800', lineHeight: 16},

  tileBg: {
    minHeight: 160,
    justifyContent: 'flex-end',
  },
  // resizeMode is set inline on imageStyle so RN propagates it to the
  // underlying <Image>. 'cover' fills the tile with the grass without
  // letterboxing on any aspect ratio.
  tileBgImage: {resizeMode: 'cover'},

  // Bottom-left placement mirrors the historical broadcast anchor — the
  // tile is a mini-preview of how the overlay sits on a real court feed.
  scoreboardWrap: {
    alignItems: 'flex-start',
    padding: 12,
  },

  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
  },
  nextBtn: {alignSelf: 'stretch'},
});
