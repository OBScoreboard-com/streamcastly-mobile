import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Rect, Defs, LinearGradient, Stop, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';

/**
 * BadmintonScoreboard1 — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/badminton-scoreboard-1.tsx).
 *
 * Structure (viewBox height 150, width derived — see below): a dark two-row
 * panel carrying the names, then one column per COMPLETED game, then a rounded
 * capsule holding the live rally score.
 *
 * The width is reserved for the whole match rather than fitted to what is on
 * screen. That is deliberate and copied from the web: the SVG scales to its
 * viewBox, so a width that grew with each completed game would shrink the whole
 * overlay every time a game finished. `bestOf` comes from the board model
 * (scoring/index.js#toBoard) for exactly this.
 *
 * Not ported: the per-element framer-motion choreography (digits rolling,
 * columns scaling open, the serve ring springing in). react-native-svg cannot
 * animate individual elements, so the board uses the app's single
 * `AnimatedEntrance` like every other one.
 *
 * The inner-shadow filters are also absent, but NOT because they are
 * unsupported — react-native-svg 15 implements SVG filters natively. They were
 * left out when the board was ported under the mistaken belief that it had no
 * filter support, and can be restored with a `<Filter>` + `<FeGaussianBlur>` /
 * `<FeOffset>` stack matching the web's.
 */
const VIEWBOX_H = 150;
const COL_W = 78;
const COL_X0 = 384;
const BOX_W = 73;
const CAPSULE_BASE_X = COL_X0 + 2;
const CAPSULE_W = 56;

// The web sets `font-family: Sora` with `font-weight: 600`. React Native has no
// cascade to pick a weight out of a family, so the pair is collapsed to the one
// bundled face — the same reason overlayFonts exists for the exported arts.
const FONT = resolveFontFamily('Sora', 600);
const NAME_SIZE = 25;
const DIGIT_SIZE = 30;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#1B1B1B',
  c3: '#ffffff',
  c5: '#ffffff',
  // Declared by the web registry but never painted with by the web component
  // either. Carried so the palette matches exactly rather than silently
  // diverging — the parity test compares these maps.
  c7: '#ffffff',
  c8: '#ffffff',
  c9: '#000000',
  c10: '#ffffff',
};

const COLOR_LABELS = {
  c1: 'Panel Background',
  c3: 'Name Text',
  c5: 'Score Text',
  c7: 'Games Won Text',
  c8: 'Capsule Background',
  c9: 'Capsule Text',
  c10: 'Server Indicator',
};

const COLOR_GROUPS = {
  Panel: ['c1'],
  Text: ['c3', 'c5', 'c7'],
  Capsule: ['c8', 'c9'],
  Server: ['c10'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

// The shuttle glyph marking the serving row, at its fixed x in the art.
const SERVE_A_D =
  'M359.813 36a5.814 5.814 0 0 0-4.111 9.923 5.814 5.814 0 0 0 8.221-8.22 5.8 5.8 0 0 0-4.11-1.703m0 7.266a1.454 1.454 0 1 1-.001-2.908 1.454 1.454 0 0 1 .001 2.908';
const SERVE_B_D =
  'M359.813 102a5.812 5.812 0 1 0 0 11.624 5.812 5.812 0 0 0 0-11.624m0 7.266a1.46 1.46 0 0 1-1.343-.897 1.455 1.455 0 0 1 1.059-1.982 1.455 1.455 0 0 1 1.737 1.425 1.45 1.45 0 0 1-1.453 1.454';

const BadmintonScoreboard1 = forwardRef(function BadmintonScoreboard1(
  {
    teamA = 'Player A',
    teamB = 'Player B',
    // Rally sports: the live game's running score.
    pointsA = 0,
    pointsB = 0,
    // [{a, b}…] finished games first, the in-progress one last.
    sets = [],
    bestOf = 3,
    servingTeam = null,
    flagA = null,
    flagB = null,
    logoA = null,
    logoB = null,
    matchOver = false,
    colors = null,
    width = 480,
    animated = true,
  },
  ref,
) {
  const c = mergeColors(DEFAULT_COLORS, colors);

  // `sets` is the sport-neutral column model: finished games first, the live one
  // last — EXCEPT once the match is decided, when there is no live column (the
  // deciding game is already the final entry, so scoring/index.js#toBoard stops
  // appending one). Slicing unconditionally ate the deciding game's column.
  const history = matchOver ? sets || [] : (sets || []).slice(0, -1);
  // Columns are reserved for the whole match up front, so the board never
  // re-fits itself as games complete. A best-of-N that runs the distance needs
  // one more column than that reserve: the web draws `gameNumber + 1` columns
  // at match end and lets the last overflow its viewBox, which react-native-svg
  // would CLIP, so the reserve grows here instead of the column being dropped.
  const maxHist = Math.max(0, bestOf - 1);
  const colCount = Math.max(maxHist, history.length);
  const visibleCount = history.length;
  const capsuleShift = visibleCount * COL_W;

  // Reserve the full match width so the board never re-fits mid-match.
  const vbWidth =
    CAPSULE_BASE_X + colCount * COL_W + (matchOver ? 0 : CAPSULE_W + 2);
  const height = (width * VIEWBOX_H) / vbWidth;

  const digit = (x, y, fill, value) => (
    <SvgText
      x={x}
      y={y}
      fill={fill}
      fontFamily={FONT}
      fontSize={DIGIT_SIZE}
      textAnchor="middle">
      {String(value)}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${vbWidth} ${VIEWBOX_H}`}>
          <Defs>
            {history.map((_, i) => {
              const cx = COL_X0 + i * COL_W + BOX_W / 2;
              return (
                <LinearGradient
                  key={i}
                  id={`bs1-col-${i}`}
                  gradientUnits="userSpaceOnUse"
                  x1={cx}
                  y1={14}
                  x2={cx}
                  y2={69}>
                  <Stop offset={0} stopColor="#414141" />
                  <Stop offset={1} stopColor="#000000" />
                </LinearGradient>
              );
            })}
          </Defs>

          {/* Row 1 panel: fixed left plate + the extension the columns sit on */}
          <Path d={`M9 34C9 20.193 20.193 9 34 9H${COL_X0}V75H9Z`} fill={c.c1} />
          <Rect x={COL_X0} y={9} width={capsuleShift} height={66} fill={c.c1} />

          {/* Row 2 panel, mirrored */}
          <Path d={`M9 75H${COL_X0}V141H34C20.193 141 9 129.807 9 116Z`} fill={c.c1} />
          <Rect x={COL_X0} y={75} width={capsuleShift} height={66} fill={c.c1} />

          <Crest mark={flagA || logoA} x={10} y={14} size={56} />
          <Crest mark={flagB || logoB} x={10} y={80} size={56} />

          {/* Names */}
          <SvgText
            x={108.433}
            y={50.5}
            fill={c.c3}
            fontFamily={FONT}
            fontSize={NAME_SIZE}>
            {teamA}
          </SvgText>
          <SvgText
            x={106.433}
            y={117.5}
            fill={c.c3}
            fontFamily={FONT}
            fontSize={NAME_SIZE}>
            {teamB}
          </SvgText>

          {/* One column per completed game */}
          {history.map((col, i) => {
            const x = COL_X0 + i * COL_W;
            const cx = x + BOX_W / 2;
            return (
              <React.Fragment key={i}>
                <Path d={`M${x} 14h${BOX_W}v55h-${BOX_W}z`} fill={`url(#bs1-col-${i})`} />
                <Path d={`M${x} 80h${BOX_W}v55h-${BOX_W}z`} fill={`url(#bs1-col-${i})`} />
                {digit(cx, 53.2, c.c5, col.a)}
                {digit(cx, 119.2, c.c5, col.b)}
              </React.Fragment>
            );
          })}

          {/* Serve shuttle on the serving row */}
          {servingTeam ? (
            <Path d={servingTeam === 'A' ? SERVE_A_D : SERVE_B_D} fill={c.c10} />
          ) : null}

          {/* Live rally capsule — slides right as completed games appear */}
          {matchOver ? null : (
            <>
              <Path
                d={`M${CAPSULE_BASE_X + capsuleShift + 33} 11c12.703 0 23 10.298 23 23v39h-56V11z`}
                fill={c.c8}
              />
              <Path
                d={`M${CAPSULE_BASE_X + capsuleShift + 56} 77v39c0 12.703-10.297 23-23 23h-33V77z`}
                fill={c.c8}
              />
              {digit(CAPSULE_BASE_X + capsuleShift + 28, 53.2, c.c9, pointsA)}
              {digit(CAPSULE_BASE_X + capsuleShift + 28, 119.2, c.c9, pointsB)}
            </>
          )}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default BadmintonScoreboard1;
