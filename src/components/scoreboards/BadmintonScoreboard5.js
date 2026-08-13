import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Rect, Defs, LinearGradient, Stop, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';

/**
 * BadmintonScoreboard5 — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/badminton-scoreboard-5.tsx).
 *
 * The most hand-drawn of the six: copper and green gradient rows, hexagonal
 * score cells with an inner bevel, gradient-filled gold text, and a triangular
 * serve wedge. Unlike its siblings almost nothing here is a colour slot — the
 * registry exposes only the right panel, and every other value is baked into
 * the art, so the constants below are the source's own.
 *
 * See BadmintonScoreboard1 for the width-reservation and animation notes. The
 * decorative wave sweeps across each row are carried here (unlike board 6),
 * because their gradient is a simple white-to-transparent fade that
 * react-native-svg reproduces exactly.
 */
const VIEWBOX_H = 139;
const COL_X0 = 383;
const COL_W = 77;
const RIGHT_BASE_X = 377;
const RIGHT_W = 85;

const NAME_FONT = resolveFontFamily('Spline Sans', 600);
const DIGIT_FONT = resolveFontFamily('Spline Sans Mono', 700);
const TEXT_SIZE = 30;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#d5b67d',
  // Declared by the registry but never read by the web component — its names
  // and scores are painted with the gold gradient below. Carried so the
  // palettes match exactly.
  c2: '#dbb564',
};

const COLOR_LABELS = {
  c1: 'Right Panel Background',
  c2: 'Name & Score Text',
};

const COLOR_GROUPS = {
  'Right Panel': ['c1'],
  Text: ['c2'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

// Hexagonal score cells — outer plate and inner bevel, per row.
const hexOuterR1 = x => `M${x + 0.5} 9h58l6.5 7v39.5l-6.5 8.5h-58l-6.5-8.5V16z`;
const hexInnerR1 = x =>
  `M${x + 5.493} 14h49.014L${x + 60} 19.855V52.89L${x + 54.507} 60h-49.014L${x} 52.89V19.856z`;
const hexOuterR2 = x => `M${x + 0.5} 75h58l6.5 7v39.5l-6.5 8.5h-58l-6.5-8.5V82z`;
const hexInnerR2 = x =>
  `M${x + 5.493} 80h49.014L${x + 60} 85.855v33.036L${x + 54.507} 126h-49.014L${x} 118.891V85.854z`;

/** The gold sheen used for every name and score. */
const GoldGradient = ({id, y1, y2}) => (
  <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={y1} x2={0} y2={y2}>
    <Stop offset={0} stopColor="#dbb564" />
    <Stop offset={0.5} stopColor="#ffde98" />
    <Stop offset={1} stopColor="#dbb564" />
  </LinearGradient>
);

const BadmintonScoreboard5 = forwardRef(function BadmintonScoreboard5(
  {
    teamA = 'Player A',
    teamB = 'Player B',
    pointsA = 0,
    pointsB = 0,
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
  const rowBgMaxX = RIGHT_BASE_X + visibleCount * COL_W;

  const vbWidth = RIGHT_BASE_X + colCount * COL_W + (matchOver ? 1 : RIGHT_W + 1);
  const height = (width * VIEWBOX_H) / vbWidth;

  const digit = (x, y, gradId, value) => (
    <SvgText
      x={x}
      y={y}
      fill={`url(#${gradId})`}
      fontFamily={DIGIT_FONT}
      fontSize={TEXT_SIZE}
      textAnchor="middle">
      {String(value)}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${vbWidth} ${VIEWBOX_H}`}>
          <Defs>
            <LinearGradient id="b5-row1" gradientUnits="userSpaceOnUse" x1={0} y1={66} x2={0} y2={0}>
              <Stop offset={0} stopColor="#8c3104" />
              <Stop offset={1} stopColor="#612000" />
            </LinearGradient>
            <LinearGradient id="b5-row2" gradientUnits="userSpaceOnUse" x1={0} y1={66} x2={0} y2={2.5}>
              <Stop offset={0} stopColor="#004724" />
              <Stop offset={1} stopColor="#214835" />
            </LinearGradient>
            <GoldGradient id="b5-name1" y1={26.5} y2={83.235} />
            <GoldGradient id="b5-name2" y1={92.5} y2={151.037} />
            <GoldGradient id="b5-score1" y1={25.5} y2={47} />
            <GoldGradient id="b5-score2" y1={90.5} y2={112} />
            <LinearGradient id="b5-serve1" gradientUnits="userSpaceOnUse" x1={358} y1={20} x2={358} y2={54}>
              <Stop offset={0} stopColor="#fcdb95" />
              <Stop offset={0.505} stopColor="#ffe2a6" />
              <Stop offset={1} stopColor="#fcdb95" />
            </LinearGradient>
            <LinearGradient id="b5-serve2" gradientUnits="userSpaceOnUse" x1={358} y1={86} x2={358} y2={120}>
              <Stop offset={0} stopColor="#fcdb95" />
              <Stop offset={0.505} stopColor="#ffe2a6" />
              <Stop offset={1} stopColor="#fcdb95" />
            </LinearGradient>
            {/* The row sweeps: white fading to nothing. */}
            <LinearGradient id="b5-wave1" gradientUnits="userSpaceOnUse" x1={0} y1={43.741} x2={0} y2={69}>
              <Stop offset={0} stopColor="#ffffff" stopOpacity={0.08} />
              <Stop offset={1} stopColor="#ffffff" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="b5-wave2" gradientUnits="userSpaceOnUse" x1={0} y1={109.741} x2={0} y2={135}>
              <Stop offset={0} stopColor="#ffffff" stopOpacity={0.08} />
              <Stop offset={1} stopColor="#ffffff" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="b5-divider" gradientUnits="userSpaceOnUse" x1={0} y1={67.5} x2={rowBgMaxX} y2={67.5}>
              <Stop offset={0} stopColor="#fee1a2" stopOpacity={0} />
              <Stop offset={0.221} stopColor="#fee1a2" stopOpacity={1} />
              <Stop offset={0.733} stopColor="#fee1a2" stopOpacity={1} />
              <Stop offset={1} stopColor="#fee1a2" stopOpacity={0} />
            </LinearGradient>
          </Defs>

          {/* Rows */}
          <Rect x={0} y={4} width={rowBgMaxX} height={66} fill="url(#b5-row1)" />
          <Rect x={0} y={70} width={rowBgMaxX} height={66} fill="url(#b5-row2)" />

          {/* Decorative sweeps */}
          <Path
            d={`M0 43.741S128 36 262 36s${rowBgMaxX - 262} 5.297 ${rowBgMaxX - 262} 5.297V69H0z`}
            fill="url(#b5-wave1)"
          />
          <Path
            d={`M0 109.741S128 102 262 102s${rowBgMaxX - 262} 5.297 ${rowBgMaxX - 262} 5.297V135H0z`}
            fill="url(#b5-wave2)"
          />

          {/* Hairline between the rows */}
          <Rect x={0} y={67} width={rowBgMaxX} height={1} fill="url(#b5-divider)" />

          <Crest mark={flagA || logoA} x={5} y={8} size={56} />
          <Crest mark={flagB || logoB} x={5} y={74} size={56} />

          <SvgText x={99.352} y={47.905} fill="url(#b5-name1)" fontFamily={NAME_FONT} fontSize={TEXT_SIZE}>
            {teamA}
          </SvgText>
          <SvgText x={99.005} y={113.905} fill="url(#b5-name2)" fontFamily={NAME_FONT} fontSize={TEXT_SIZE}>
            {teamB}
          </SvgText>

          {/* One hexagonal cell per completed game */}
          {history.map((col, i) => {
            const x = COL_X0 + i * COL_W;
            const cx = x + 30;
            return (
              <React.Fragment key={i}>
                <Path d={hexOuterR1(x)} fill="#a24415" />
                <Path d={hexInnerR1(x)} fill="#702802" stroke="#913100" />
                <Path d={hexOuterR2(x)} fill="#285a3f" />
                <Path d={hexInnerR2(x)} fill="#1c3d2c" stroke="#004521" />
                {digit(cx, 46.905, 'b5-score1', col.a)}
                {digit(cx, 112.905, 'b5-score2', col.b)}
              </React.Fragment>
            );
          })}

          {/* Serve wedge on the serving row */}
          {servingTeam ? (
            <Path
              d={servingTeam === 'A' ? 'M349 37.515 367 20v34z' : 'M349 103.515 367 86v34z'}
              fill={servingTeam === 'A' ? 'url(#b5-serve1)' : 'url(#b5-serve2)'}
            />
          ) : null}

          {/* Right panel — the live rally score in its own hexagons */}
          {matchOver ? null : (
            <>
              <Path d={`M${rowBgMaxX} 4h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c1} />
              <Path d={`M${rowBgMaxX} 69h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c1} />
              <Path d={`M${rowBgMaxX + RIGHT_W} 70v-2h-${RIGHT_W}v4h${RIGHT_W}z`} fill="#ffe6b9" />
              <Path d={hexOuterR1(rowBgMaxX + 13)} fill="#a24415" />
              <Path d={hexInnerR1(rowBgMaxX + 13)} fill="#702802" stroke="#913100" />
              <Path d={hexOuterR2(rowBgMaxX + 13)} fill="#285a3f" />
              <Path d={hexInnerR2(rowBgMaxX + 13)} fill="#1c3d2c" stroke="#004521" />
              {digit(rowBgMaxX + 43, 46.905, 'b5-score1', pointsA)}
              {digit(rowBgMaxX + 43, 112.905, 'b5-score2', pointsB)}
            </>
          )}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default BadmintonScoreboard5;
