import React, {memo, startTransition, useCallback, useEffect, useState} from 'react';
import {View, Text, TouchableOpacity, Image} from 'react-native';
import OverlayBoundary from '../../../components/overlays/OverlayBoundary';
import ScoreboardPreview from '../../../components/ScoreboardPreview';
import {PlusIcon, MinusIcon, CheckIcon} from '../../../components/ui';
import styles from './OverlayTile.styles';

/**
 * One catalog tile — a small preview of the overlay with an Add/Remove toggle.
 *
 * SHARED by the two places overlays are browsed: the themed library sheet
 * (OverlayLibrarySheet, over the app's own surfaces) and the Go Live overlays
 * pane (OverlayPicker, over a live camera feed). They cannot use the theme in
 * common — one is themed light/dark, the other is a fixed viewfinder dark — so
 * the tile takes a plain COLOURS OBJECT rather than reading useTheme() itself.
 *
 * Web graphics show a pre-rasterized `item.thumb` (native Image decode) rather
 * than the live SvgXml document. Colourful is ~1.3MB of XML; parsing it on the
 * JS thread during a fling is what made this pane hitch. Scoreboards stay as
 * ScoreboardPreview (React trees, not megabyte XML). Burn-in and placement
 * still mount the real component.
 *
 * colors: {surface, border, borderActive, previewBg, text, textSubtle,
 *          addBg, addOn, removeBg, danger, success}
 *
 * artEnabled: the host list flips this false for the length of a scroll so new
 * tiles paint chrome only (name + Add). Once a preview has mounted it stays
 * mounted, so scrolling back over it is free.
 */

/**
 * Scroll-idle flag for the catalog lists. Art mounts only while this is true,
 * so a fling never pays preview work per newly revealed row. End-drag with no
 * remaining velocity counts as idle: on some platforms momentum-end never
 * fires for a drag that was already stopped.
 */
export function useListIdle() {
  const [idle, setIdle] = useState(true);
  const onScrollBeginDrag = useCallback(() => setIdle(false), []);
  const onMomentumScrollEnd = useCallback(() => setIdle(true), []);
  const onScrollEndDrag = useCallback(e => {
    const v = e.nativeEvent.velocity?.y ?? 0;
    if (Math.abs(v) < 0.05) setIdle(true);
  }, []);
  return {idle, onScrollBeginDrag, onMomentumScrollEnd, onScrollEndDrag};
}

function OverlayArtBody({item, sport, colors, previewWidth}) {
  if (item.thumb) {
    return <Image source={item.thumb} resizeMode="contain" style={styles.previewThumb} />;
  }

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

export function OverlayArtPreview({item, sport, colors, previewWidth, enabled = true}) {
  const [mounted, setMounted] = useState(false);
  const [raster, setRaster] = useState(false);
  const isThumb = !!item.thumb;

  useEffect(() => {
    if (!enabled || mounted) return undefined;
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      if (cancelled) return;
      // Low priority: a fling that just ended should paint the next frame of
      // chrome before any preview work starts, or the hitch simply moves to
      // finger-up.
      startTransition(() => setMounted(true));
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [enabled, mounted]);

  // Rasterise AFTER the art has painted. Flagging it on the same commit as
  // mount caches the empty placeholder, which is the opposite of the point.
  // Thumbs skip this: shouldRasterizeIOS is for caching a painted SVG layer,
  // not for bitmaps the native Image pipeline already owns.
  useEffect(() => {
    if (!mounted || isThumb) return undefined;
    const t = setTimeout(() => setRaster(true), 48);
    return () => clearTimeout(t);
  }, [mounted, isThumb]);

  if (!mounted) return null;

  const body = (
    <OverlayArtBody item={item} sport={sport} colors={colors} previewWidth={previewWidth} />
  );
  if (isThumb) return body;

  return (
    <View
      collapsable={false}
      shouldRasterizeIOS={raster}
      renderToHardwareTextureAndroid={raster}>
      {body}
    </View>
  );
}

// Memoised so re-renders triggered by adding an overlay (which flips one tile's
// `added` flag) don't re-rasterise every other tile's SVG — `item`, `sport`,
// `colors` and the two handlers are all referentially stable, so only the tile
// whose `added` actually changed re-renders. `artEnabled` is allowed to flip
// without unmounting art that is already up (OverlayArtPreview keeps it).
const OverlayTile = memo(function OverlayTile({
  item,
  added,
  removable,
  sport,
  colors,
  onAdd,
  onRemove,
  artEnabled = true,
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
        <OverlayArtPreview
          item={item}
          sport={sport}
          colors={colors}
          enabled={artEnabled}
        />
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
