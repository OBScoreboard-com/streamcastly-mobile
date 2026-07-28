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
  baseTop: '#070C14',
  baseMid: '#0A1420',
  baseBottom: '#070D16',
  glowCore: 'rgba(77,171,247,0.20)',
  glowEdge: 'rgba(77,171,247,0)',
  floorCore: 'rgba(28,126,214,0.11)',
  floorEdge: 'rgba(28,126,214,0)',
};

// SVG `stop-color` carries no alpha channel — an `rgba(…)` string handed to
// stopColor renders FULLY OPAQUE. Every glow token is rgba (they double as real
// background fills elsewhere, where the alpha does work), so the "soft" halo
// shipped as a solid accent wash across the top third of every screen, ending
// in a hard edge where the radial ran out. Split the alpha off and give it to
// stopOpacity, which is where SVG actually wants it.
function alpha(c) {
  const m = /^rgba?\(([^)]+)\)$/i.exec(c || '');
  if (!m) return [c, 1];
  const p = m[1].split(',').map(s => s.trim());
  const a = p.length > 3 ? parseFloat(p[3]) : 1;
  return [`rgb(${p[0]},${p[1]},${p[2]})`, Number.isNaN(a) ? 1 : a];
}

export default function Backdrop({variant = 'screen'}) {
  const {palette: t} = useTheme();
  const {width, height} = useWindowDimensions();
  const auth = variant === 'auth';
  const vibrant = variant === 'vibrant';

  const [glowC, glowA] = alpha(auth ? t.glow : t.glowSoft);
  const [softC, softA] = alpha(t.glowSoft);

  if (vibrant) {
    const [vGlowC, vGlowA] = alpha(VIBRANT.glowCore);
    const [vFloorC, vFloorA] = alpha(VIBRANT.floorCore);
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
            <Stop offset="0" stopColor={vGlowC} stopOpacity={vGlowA} />
            <Stop offset="0.55" stopColor={vGlowC} stopOpacity={vGlowA * 0.32} />
            <Stop offset="1" stopColor={vGlowC} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="bd-vib-floor" cx="50%" cy="108%" rx="95%" ry="42%">
            <Stop offset="0" stopColor={vFloorC} stopOpacity={vFloorA} />
            <Stop offset="1" stopColor={vFloorC} stopOpacity="0" />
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
          {/* Three stops, not two: a linear ramp to zero reads as a visible
              ring where it lands. The mid stop puts the falloff on a curve. */}
          <Stop offset="0" stopColor={glowC} stopOpacity={glowA} />
          <Stop offset="0.5" stopColor={glowC} stopOpacity={glowA * 0.34} />
          <Stop offset="1" stopColor={glowC} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="bd-glow-corner" cx="12%" cy="98%" rx="70%" ry="55%">
          <Stop offset="0" stopColor={softC} stopOpacity={softA} />
          <Stop offset="1" stopColor={softC} stopOpacity="0" />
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
