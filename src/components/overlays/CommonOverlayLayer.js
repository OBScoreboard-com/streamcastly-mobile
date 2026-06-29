import React, {forwardRef} from 'react';
import {View, StyleSheet} from 'react-native';
import {COMMON_OVERLAYS} from './index';

/**
 * CommonOverlayLayer — composes the active common overlays into one 16:9 frame
 * so the existing capture pipeline (ViewShot → updateOverlay) can burn them in
 * exactly like a scoreboard. Renders nothing for disabled overlays.
 *
 * Props:
 *   config    map of overlayId → { enabled, theme, ...fields }
 *   tick      seconds elapsed since going live (drives countdowns + cycling)
 *   triggers  map of overlayId → bool for `triggered` overlays' visibility
 *   width     frame width (height derived 16:9)
 */
function fmt(total) {
  const s = Math.max(0, Math.floor(total));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function anchorStyle(anchor, pad) {
  switch (anchor) {
    case 'center':
      return {alignItems: 'center', justifyContent: 'center'};
    case 'bottom':
      return {alignItems: 'center', justifyContent: 'flex-end', paddingBottom: pad};
    case 'bottom-left':
      return {alignItems: 'flex-start', justifyContent: 'flex-end', padding: pad};
    case 'top-right':
      return {alignItems: 'flex-end', justifyContent: 'flex-start', padding: pad};
    default:
      return {alignItems: 'center', justifyContent: 'center'};
  }
}

// Per-overlay width as a fraction of the frame width.
const WIDTH_FRAC = {
  'stream-starting': 1.0,
  'live-in': 0.16,
  ticker: 0.94,
  subscribe: 0.27,
  matchup: 0.62,
  'watch-along': 0.94,
};

const CommonOverlayLayer = forwardRef(function CommonOverlayLayer(
  {config = {}, tick = 0, triggers = {}, width = 960, animated = true, fillParent = false},
  ref,
) {
  const height = Math.round((width * 9) / 16);
  const pad = Math.round(width * 0.03);

  // fillParent: cover the actual on-screen area (phone screens are wider than
  // 16:9, so a fixed 16:9 box would push centred content below true centre).
  // The captured copy keeps the fixed 16:9 box that matches the encoded frame.
  const frameStyle = fillParent ? StyleSheet.absoluteFill : {width, height};

  return (
    <View ref={ref} collapsable={false} style={[styles.frame, frameStyle]}>
      {COMMON_OVERLAYS.map(o => {
        const c = config[o.id];
        if (!c || !c.enabled) return null;
        if (o.behaviour === 'triggered' && !triggers[o.id]) return null;

        const Comp = o.component;
        const w = Math.round(width * (WIDTH_FRAC[o.id] || 0.4));
        const props = {...c, theme: c.theme, width: w, animated, fullBleed: o.full};
        delete props.enabled;

        // Live-derived values.
        if (o.behaviour === 'timed') {
          const remaining = (c.countdownSeconds ?? 0) - tick;
          // Once the countdown finishes, drop the overlay so the live feed
          // (and the scoreboard) shows through.
          if (remaining <= 0) return null;
          props.time = fmt(remaining);
        } else if (o.behaviour === 'cycling') {
          const lines = String(c.messages || '')
            .split('\n')
            .map(l => l.trim())
            .filter(Boolean);
          if (lines.length) props.message = lines[Math.floor(tick / 4) % lines.length];
        }

        return (
          <View key={o.id} style={[StyleSheet.absoluteFill, anchorStyle(o.anchor, pad)]} pointerEvents="none">
            <Comp {...props} />
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {backgroundColor: 'transparent', overflow: 'hidden'},
});

export default CommonOverlayLayer;
