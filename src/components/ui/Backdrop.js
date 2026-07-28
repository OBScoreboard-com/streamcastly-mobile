import React from 'react';
import {StyleSheet, useWindowDimensions} from 'react-native';
import Svg, {Defs, LinearGradient, RadialGradient, Stop, Rect} from 'react-native-svg';
import {useTheme} from '../../theme/ThemeContext';

// Full-bleed gradient backdrop with soft accent glows.
//
//   variant="screen" (default) — a single restrained top halo over the theme
//     gradient; keeps content screens legible while adding depth.
//   variant="auth"             — a stronger top glow plus a bottom-corner wash.
//   variant="vibrant"          — an immersive sports-broadcast gradient (deep
//     navy → electric blue) with a bright central glow. Used for onboarding /
//     marketing surfaces; intentionally the same in light & dark.
//
// Rendered with pointerEvents="none" so it never intercepts touches; mount it
// as the first child of an unpadded root (see <Screen backdrop />).

// Cinematic onboarding backdrop: a deep near-black navy base lit by a single
// focused accent glow (the "light source" behind the hero icon) plus a faint
// floor glow. Rooted in the brand blue hue but premium through depth/contrast
// rather than a flat fill. Fixed / theme-independent.
const VIBRANT = {
  baseTop: '#080A06',
  baseMid: '#0E1209',
  baseBottom: '#080A06',
  glowCore: 'rgba(194,239,79,0.20)',
  glowEdge: 'rgba(194,239,79,0)',
  floorCore: 'rgba(143,187,37,0.11)',
  floorEdge: 'rgba(143,187,37,0)',
};

export default function Backdrop({variant = 'screen'}) {
  const {palette: t} = useTheme();
  const {width, height} = useWindowDimensions();
  const auth = variant === 'auth';
  const vibrant = variant === 'vibrant';

  if (vibrant) {
    return (
      <Svg
        style={StyleSheet.absoluteFill}
        width={width}
        height={height}
        pointerEvents="none">
        <Defs>
          <LinearGradient id="bd-vib" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={VIBRANT.baseTop} />
            <Stop offset="0.5" stopColor={VIBRANT.baseMid} />
            <Stop offset="1" stopColor={VIBRANT.baseBottom} />
          </LinearGradient>
          <RadialGradient id="bd-vib-glow" cx="50%" cy="34%" rx="78%" ry="46%">
            <Stop offset="0" stopColor={VIBRANT.glowCore} />
            <Stop offset="1" stopColor={VIBRANT.glowEdge} />
          </RadialGradient>
          <RadialGradient id="bd-vib-floor" cx="50%" cy="108%" rx="95%" ry="42%">
            <Stop offset="0" stopColor={VIBRANT.floorCore} />
            <Stop offset="1" stopColor={VIBRANT.floorEdge} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill="url(#bd-vib)" />
        <Rect x="0" y="0" width={width} height={height} fill="url(#bd-vib-glow)" />
        <Rect x="0" y="0" width={width} height={height} fill="url(#bd-vib-floor)" />
      </Svg>
    );
  }

  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width={width}
      height={height}
      pointerEvents="none">
      <Defs>
        <LinearGradient id="bd-base" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={t.gradientFrom} />
          <Stop offset="1" stopColor={t.gradientTo} />
        </LinearGradient>
        <RadialGradient
          id="bd-glow-top"
          cx="50%"
          cy={auth ? '2%' : '-8%'}
          rx={auth ? '85%' : '90%'}
          ry={auth ? '55%' : '38%'}>
          <Stop offset="0" stopColor={auth ? t.glow : t.glowSoft} />
          <Stop offset="1" stopColor={auth ? t.glow : t.glowSoft} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="bd-glow-corner" cx="12%" cy="98%" rx="70%" ry="55%">
          <Stop offset="0" stopColor={t.glowSoft} />
          <Stop offset="1" stopColor={t.glowSoft} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#bd-base)" />
      <Rect x="0" y="0" width={width} height={height} fill="url(#bd-glow-top)" />
      {auth ? (
        <Rect x="0" y="0" width={width} height={height} fill="url(#bd-glow-corner)" />
      ) : null}
    </Svg>
  );
}
