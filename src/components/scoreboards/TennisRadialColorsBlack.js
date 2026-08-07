import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {
  Path,
  Circle,
  Ellipse,
  Defs,
  ClipPath,
  Filter,
  FeGaussianBlur,
  G,
  Text as SvgText,
} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {mergeColors, toWebPointLabel} from './webBoardKit';

/**
 * TennisRadialColorsBlack — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/tennis-radial-colors-black-svg.tsx).
 *
 * A black bar lit from behind by coloured "blobs", with the sets in circular
 * badges and the live point on the right.
 *
 * The blobs use the REAL `feGaussianBlur` (stdDeviation 32.5), exactly as the
 * web does — that blur is the design; without it the board is five garish
 * ellipses rather than a soft wash. react-native-svg implements SVG filters
 * natively (RNSVGFeGaussianBlur on iOS, FeGaussianBlurView on Android) and maps
 * them from XML, so no approximation is needed. An earlier version of this file
 * faked the blur with radial gradients on the mistaken belief that filters were
 * unsupported; if a filter ever has to be dropped, say so here rather than
 * silently substituting, because the two do not look the same.
 *
 * Jeko is commercial and nobody ships it — the web substitutes Futura PT
 * (lib/_svgs/_fonts/team-font.css) and so does this, via the shared font map.
 */
const VIEWBOX_W = 625;
const VIEWBOX_H = 146;
const ASPECT = VIEWBOX_W / VIEWBOX_H;

const NAME_FONT = resolveFontFamily('Jeko-Bold', 700);
const CIRCLE_FONT = resolveFontFamily('Jeko-Medium', 500);
const NAME_SIZE = 30;
const CIRCLE_SIZE = 23;
const NOTICE_SIZE = 25.93;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#000000',
  c2: '#ffffff',
  c3: '#000000',
  c4: '#ffffff',
  c5: '#ffffff',
  c6: '#ffffff',
  c7: '#ffffff',
  c8: '#000000',
  c9: '#ff0099',
  c10: '#ff29a8',
  c11: '#ff4473',
  c12: '#ffbb00',
  c13: '#ffffff',
  c14: '#8900c9',
  c15: '#ffccff',
  c16: '#00dd81',
};

const COLOR_LABELS = {
  c1: 'Notice Background',
  c2: 'Notice Text',
  c3: 'Board Background',
  c4: 'Player Text',
  c5: 'Score Text',
  c6: 'Divider/Server Indicator',
  c7: 'Set Circle Background',
  c8: 'Set Circle Text',
  c9: 'Blob Magenta',
  c10: 'Blob Pink',
  c11: 'Blob Rose',
  c12: 'Blob Yellow',
  c13: 'Blob White',
  c14: 'Blob Gradient Start',
  c15: 'Blob Gradient End',
  c16: 'Blob Green',
};

const COLOR_GROUPS = {
  Notice: ['c1', 'c2'],
  Board: ['c3'],
  Text: ['c4', 'c5'],
  Accents: ['c6'],
  'Set Circles': ['c7', 'c8'],
  ' Blobs': ['c9', 'c10', 'c11', 'c12', 'c13', 'c14', 'c15', 'c16'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

// The five blobs, verbatim from the art — untouched sizes, because the blur is
// applied for real rather than approximated by growing them.
const BLOBS = [
  {slot: 'c9', cx: 241.708, cy: 206.431, rx: 141.744, ry: 57.155, rotate: 9.052},
  {slot: 'c10', cx: 458.441, cy: 190.366, rx: 58.121, ry: 74.189, rotate: 103.809},
  {slot: 'c11', cx: 388.013, cy: 182.161, rx: 63.591, ry: 73.505, rotate: 79.925},
  {slot: 'c12', cx: 522.5, cy: 272.51, rx: 130.5, ry: 114.5, rotate: 90},
  {slot: 'c13', cx: 662.523, cy: 254.248, rx: 124.795, ry: 49.428, rotate: 73.814},
];
// The web's own stdDeviation for the group blur.
const BLUR_REACH = 32.5;

const TennisRadialColorsBlack = forwardRef(function TennisRadialColorsBlack(
  {
    teamA = 'Player A',
    teamB = 'Player B',
    pointsA = '0',
    pointsB = '0',
    gamesA = 0,
    gamesB = 0,
    setsA = 0,
    setsB = 0,
    servingTeam = null,
    notice = '',
    showNotice = false,
    colors = null,
    width = 480,
    animated = true,
  },
  ref,
) {
  const height = width / ASPECT;
  const c = mergeColors(DEFAULT_COLORS, colors);
  const noticeVisible = showNotice && !!notice;

  const name = (x, y, fill, value, anchor) => (
    <SvgText x={x} y={y} fill={fill} fontFamily={NAME_FONT} fontSize={NAME_SIZE} textAnchor={anchor}>
      {value}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          <Defs>
            {/* The board area, so the blobs cannot spill past it. */}
            <ClipPath id="trc-board">
              <Path d="M0 37h625v109H0z" />
            </ClipPath>
            {/* The web blurs the whole blob group as one; same here. */}
            <Filter
              id="trc-blur"
              filterUnits="userSpaceOnUse"
              x={-200}
              y={-200}
              width={VIEWBOX_W + 400}
              height={VIEWBOX_H + 400}>
              <FeGaussianBlur stdDeviation={BLUR_REACH} />
            </Filter>
          </Defs>

          {/* Notice banner */}
          {noticeVisible ? (
            <>
              <Path d="M0 0h279v37H0z" fill={c.c1} />
              <SvgText
                x={135}
                y={28.42}
                fill={c.c2}
                fontFamily={NAME_FONT}
                fontSize={NOTICE_SIZE}
                textAnchor="middle">
                {notice}
              </SvgText>
            </>
          ) : null}

          {/* Board plate, then the blob wash clipped to it */}
          <Path d="M0 37h625v109H0z" fill={c.c3} />
          <G clipPath="url(#trc-board)">
            <G filter="url(#trc-blur)">
              {BLOBS.map(b => (
                <Ellipse
                  key={b.slot}
                  cx={b.cx}
                  cy={b.cy}
                  rx={b.rx}
                  ry={b.ry}
                  fill={c[b.slot]}
                  transform={`rotate(${b.rotate} ${b.cx} ${b.cy})`}
                />
              ))}
            </G>
          </G>

          {/* Row divider */}
          <Path d="M26 91h576v1H26z" fill={c.c6} />

          {/* Names, games and the live point */}
          {name(76, 75.42, c.c4, teamA)}
          {name(76, 130.42, c.c4, teamB)}
          {name(450, 75.42, c.c5, String(setsA))}
          {name(450, 130.42, c.c5, String(setsB))}
          {name(575, 75.42, c.c5, toWebPointLabel(pointsA), 'middle')}
          {name(575, 130.42, c.c5, toWebPointLabel(pointsB), 'middle')}

          {/* Set circles */}
          <Circle cx={516} cy={64} r={17} fill={c.c7} />
          <Circle cx={516} cy={119} r={17} fill={c.c7} />
          <SvgText x={516} y={72.03} fill={c.c8} fontFamily={CIRCLE_FONT} fontSize={CIRCLE_SIZE} textAnchor="middle">
            {String(gamesA)}
          </SvgText>
          <SvgText x={516} y={127.03} fill={c.c8} fontFamily={CIRCLE_FONT} fontSize={CIRCLE_SIZE} textAnchor="middle">
            {String(gamesB)}
          </SvgText>

          {/* Serve arrow */}
          {servingTeam ? (
            <Path d={servingTeam === 'A' ? 'M15 64 5 54v20l10-10Z' : 'M15 119 5 109v20l10-10Z'} fill={c.c6} />
          ) : null}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default TennisRadialColorsBlack;
