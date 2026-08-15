import React, {memo} from 'react';
import {View, Text, TouchableOpacity} from 'react-native';
import OverlayBoundary from '../../../components/overlays/OverlayBoundary';
import ScoreboardPreview from '../../../components/ScoreboardPreview';
import {PlusIcon, MinusIcon, CheckIcon} from '../../../components/ui';
import styles from './OverlayTile.styles';

/**
 * One catalog tile — the real overlay art with an Add/Remove toggle under it.
 *
 * SHARED by the two places overlays are browsed: the themed library sheet
 * (OverlayLibrarySheet, over the app's own surfaces) and the Go Live overlays
 * pane (OverlayPicker, over a live camera feed). They cannot use the theme in
 * common — one is themed light/dark, the other is a fixed viewfinder dark — so
 * the tile takes a plain COLOURS OBJECT rather than reading useTheme() itself.
 *
 * That indirection is the whole reason this file exists: the art preview has
 * real subtleties (a scoreboard previews through ScoreboardPreview, a web
 * graphic renders its own component with default fields, a timed one needs a
 * synthetic clock value), and two copies of that would drift the moment a new
 * behaviour was added.
 *
 * colors: {surface, border, borderActive, previewBg, text, textSubtle,
 *          addBg, addOn, removeBg, danger, success}
 */
export function OverlayArtPreview({item, sport, colors, previewWidth}) {
  if (item.kind === 'scoreboard') {
    return <ScoreboardPreview scoreboardId={item.id} sport={sport} width={previewWidth ?? 130} />;
  }

  // If the component throws (or there isn't one), show a label chip instead.
  const labelFallback = (
    <View>
      <Text style={[styles.previewLabel, {color: colors.text}]} numberOfLines={2}>
        {item.name}
      </Text>
      <Text style={[styles.previewSub, {color: colors.textSubtle}]}>
        {(item.behaviour || 'graphic').toUpperCase()}
      </Text>
    </View>
  );

  const Comp = item.component;
  if (!Comp) return labelFallback;

  const props = {
    width: item.full ? 150 : 172,
    animated: false,
    fullBleed: item.full,
  };
  for (const f of item.fields || []) props[f.key] = f.default;
  if (item.themes && item.themes.length) props.theme = item.themes[0];
  if (item.behaviour === 'timed') {
    const secs = Math.max(0, Number(props.countdownSeconds) || 0);
    props.time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  } else if (item.behaviour === 'cycling') {
    const first = String(props.messages || '')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)[0];
    if (first) props.message = first;
  }

  return (
    <OverlayBoundary fallback={labelFallback}>
      <Comp {...props} />
    </OverlayBoundary>
  );
}

// Memoised so re-renders triggered by adding an overlay (which flips one tile's
// `added` flag) don't re-rasterise every other tile's SVG — `item`, `sport`,
// `colors` and the two handlers are all referentially stable, so only the tile
// whose `added` actually changed re-renders.
const OverlayTile = memo(function OverlayTile({
  item,
  added,
  removable,
  sport,
  colors,
  onAdd,
  onRemove,
}) {
  // The tile is a TOGGLE: tap to add, tap again to remove. An added tile is
  // outlined in the accent colour so "already in your stack" still reads at a
  // glance, and the pill says Remove rather than Added — a pill that only
  // reports state gives no clue that tapping does anything.
  //
  // The exception is the LAST scoreboard: every sport stream is meant to keep
  // one, so that tile stays on the old "Added" state rather than offering a
  // Remove that would leave the stream with no board.
  const canRemove = added && removable;
  const toggle = () => {
    if (!added) return onAdd(item.id);
    if (canRemove) return onRemove(item.id);
  };
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={
        added ? (canRemove ? `Remove ${item.name}` : `${item.name}, added`) : `Add ${item.name}`
      }
      accessibilityState={{selected: added, disabled: added && !canRemove}}
      // No press feedback on the last scoreboard: an opacity flash for a tap
      // that cannot do anything reads as the action having failed.
      disabled={added && !canRemove}
      style={[
        styles.tile,
        // The added state is carried by a second point of contrast as well as
        // the colour: on the viewfinder pane the accent outline alone sits on a
        // blurred camera image, where a hairline is not reliably visible over
        // an arbitrary shot.
        added ? styles.tileAdded : styles.tileIdle,
        {
          backgroundColor: colors.surface,
          borderColor: added ? colors.borderActive : colors.border,
        },
      ]}>
      <View style={[styles.preview, {backgroundColor: colors.previewBg}]}>
        <OverlayArtPreview item={item} sport={sport} colors={colors} />
      </View>
      <View style={[styles.tileFooter, {borderTopColor: colors.border}]}>
        {/* Two lines, because several web names share a long prefix — the five
            "Title Fullscreen …" cards were indistinguishable on one line, all
            truncating to the same string. */}
        <Text style={[styles.tileName, {color: colors.text}]} numberOfLines={2}>
          {item.name}
        </Text>
        <View
          style={[
            styles.addPill,
            {backgroundColor: added ? colors.removeBg : colors.addBg},
          ]}>
          {!added ? (
            <PlusIcon size={13} color={colors.addOn} strokeWidth={3} />
          ) : canRemove ? (
            <MinusIcon size={13} color={colors.danger} strokeWidth={3} />
          ) : (
            <CheckIcon size={13} color={colors.success} strokeWidth={3} />
          )}
          <Text
            style={[
              styles.addText,
              {color: !added ? colors.addOn : canRemove ? colors.danger : colors.textSubtle},
            ]}>
            {!added ? 'Add' : canRemove ? 'Remove' : 'Added'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

export default OverlayTile;
