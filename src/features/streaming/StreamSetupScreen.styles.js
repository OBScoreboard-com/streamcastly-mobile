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

  // Read-only "Team A vs Team B" line shown when the match was configured on
  // the Stream Detail hub (this screen must not duplicate those controls).
  matchSummary: {fontSize: 16, fontWeight: '700', marginTop: 2, marginBottom: 4},

  // Two-column row used for Team A / Team B inputs.
  teamsRow: {flexDirection: 'row', gap: 12},
  halfCol: {flex: 1},
  chooseTeamBtn: {marginTop: 8, alignSelf: 'flex-start'},

  // Destination summary row — opens the per-platform config sheet.
  destRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  destGlyph: {width: 28, alignItems: 'center', justifyContent: 'center'},
  destAvatar: {width: 28, height: 28, borderRadius: 14},
  destInfo: {flex: 1, gap: 3},
  destTitle: {fontSize: 15, fontWeight: '700'},
  destStatus: {fontSize: 12.5},
  destAction: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  destActionText: {fontSize: 13, fontWeight: '700'},

  // Simulcast destination blocks (label + URL).
  simBlock: {gap: 8},
  simBlockGap: {marginTop: 12},

  // Inline-stacked sibling that follows another input (e.g. second simulcast
  // URL under the first).
  field: {marginTop: 8},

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
