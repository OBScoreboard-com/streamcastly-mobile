import React, {forwardRef, useEffect, useState} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {BROADCAST_BODY, BROADCAST_DISPLAY} from './overlayFonts';
import {AnimatedEntrance} from './anim';

/**
 * Clock / timer badges (PRISM-style "Clock/Timer" text overlays).
 *
 *   ClockBadge — live wall clock (h:mm:ss AM/PM) in a compact broadcast pill.
 *                Keeps its own 1 s interval (same pattern as WatchAlongTime);
 *                the burned copy stays current because these overlays are
 *                flagged `liveClock`, which folds the 1 Hz tick into the
 *                stack hash and re-captures each second.
 *   MatchTimer — elapsed match time. The value comes from ctx.clock (the same
 *                MM:SS the live-clock scoreboards read), fed in as the `clock`
 *                prop by the stack compositor. Shows 00:00 outside a live match.
 *
 * Broadcast graphics: heavy weights and hard contrast are deliberate — these
 * must survive video compression on a TV (see CLAUDE.md typography exemption).
 *
 * FACES ARE NAMED EXPLICITLY, not taken from the app theme. These used to read
 * `FONT_FAMILY` / `FONT_DISPLAY`, which meant restyling the app's typography
 * silently restyled a graphic that goes ON AIR — and it did: the body face swap
 * to League Spartan changed this badge before anyone asked it to. Everything
 * under components/overlays is a broadcast surface and picks its own face
 * through overlayFonts, exactly as the exported arts do.
 */


// Design box: everything scales off `width` so the compositor's widthFrac
// drives the real size.
const BASE_W = 300;

const THEMES = {
  dark: {bg: 'rgba(8,11,15,0.85)', text: '#FFFFFF', accent: '#4DABF7', border: 'rgba(255,255,255,0.25)'},
  light: {bg: 'rgba(255,255,255,0.92)', text: '#0B0E13', accent: '#1C7ED6', border: 'rgba(0,0,0,0.15)'},
  accent: {bg: '#1C7ED6', text: '#FFFFFF', accent: '#FFFFFF', border: 'rgba(255,255,255,0.35)'},
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

function wallClock(date) {
  let h = date.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())} ${ampm}`;
}

function Badge({label, value, width, theme, animated, refOuter}) {
  const t = THEMES[theme] || THEMES.dark;
  const s = width / BASE_W;
  return (
    <AnimatedEntrance enabled={animated} from="top" distance={14} style={{width}}>
      <View
        ref={refOuter}
        collapsable={false}
        style={[
          styles.pill,
          {
            width,
            paddingVertical: 10 * s,
            paddingHorizontal: 18 * s,
            borderRadius: 14 * s,
            backgroundColor: t.bg,
            borderColor: t.border,
          },
        ]}>
        {label ? (
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              {fontSize: 15 * s, letterSpacing: 1.5 * s, color: t.accent},
            ]}>
            {label}
          </Text>
        ) : null}
        <Text numberOfLines={1} style={[styles.value, {fontSize: 40 * s, color: t.text}]}>
          {value}
        </Text>
      </View>
    </AnimatedEntrance>
  );
}

export const ClockBadge = forwardRef(function ClockBadge(
  {label = '', width = 300, theme = 'dark', animated = true},
  ref,
) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <Badge
      refOuter={ref}
      label={label}
      value={wallClock(now)}
      width={width}
      theme={theme}
      animated={animated}
    />
  );
});

export const MatchTimer = forwardRef(function MatchTimer(
  {label = 'MATCH TIME', clock = '00:00', width = 300, theme = 'dark', animated = true},
  ref,
) {
  return (
    <Badge
      refOuter={ref}
      label={label}
      value={clock}
      width={width}
      theme={theme}
      animated={animated}
    />
  );
});

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {
    fontFamily: BROADCAST_BODY,
    fontWeight: '700',
  },
  value: {
    fontFamily: BROADCAST_DISPLAY,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
