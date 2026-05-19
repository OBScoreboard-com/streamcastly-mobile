import {StyleSheet} from 'react-native';

// Layout only — no colours. Theme palette is applied at render via the UI
// primitives (Screen, TextField, Chip, etc.) and a handful of inline tokens.
export default StyleSheet.create({
  // Body wraps the scrollable form + the GO LIVE action. Orientation flips
  // the axis: row in landscape (sidebar on the right), column in portrait
  // (sticky action footer at the bottom).
  bodyRow: {flex: 1, flexDirection: 'row'},
  bodyColumn: {flex: 1, flexDirection: 'column'},

  scroll: {flex: 1},
  // 16px outer padding + 14px gap between cards. Bottom padding leaves room
  // for the sticky GO LIVE footer in portrait without crowding the last chip.
  scrollContent: {padding: 16, paddingBottom: 32, gap: 14},

  // Card groupings ("Destination", "Match", "Quality"). `gap` spaces each
  // sub-section (Label + content View) inside the card so the form breathes
  // in portrait instead of cramming labels into the previous field.
  cardGroup: {gap: 18},

  // Two-column row used for Team A / Team B inputs.
  teamsRow: {flexDirection: 'row', gap: 12},
  halfCol: {flex: 1},

  // Inline-stacked sibling that follows another input (e.g. second simulcast
  // URL under the first).
  field: {marginTop: 8},

  // Scoreboard preview sits centred in the card. Chips below it get a small
  // breathing line so the preview doesn't visually merge with the picker row.
  skinPreviewWrap: {alignItems: 'center'},
  skinChips: {marginTop: 12},

  // Landscape: vertical sidebar that hosts GO LIVE on the right.
  footerLandscape: {
    justifyContent: 'center',
    padding: 16,
    borderLeftWidth: 1,
  },
  // Portrait: sticky action bar at the bottom of the screen.
  footerPortrait: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
  },
  goLiveBtn: {alignSelf: 'stretch'},
});
