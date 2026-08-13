import React, {forwardRef} from 'react';
import {View} from 'react-native';
import Svg, {Path, Defs, LinearGradient, Stop, Text as SvgText} from 'react-native-svg';
import {AnimatedEntrance} from '../overlays/anim';
import {resolveFontFamily} from '../overlays/overlayFonts';
import {Crest, mergeColors} from './webBoardKit';

/**
 * BadmintonScoreboard3 — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/badminton-scoreboard-3.tsx).
 *
 * Navy gradient rows with blue score boxes, a darker right panel for the live
 * rally, and a shuttlecock glyph marking the server. See BadmintonScoreboard1
 * for why the width is reserved for the whole match, and for what the
 * framer-motion original does that this does not.
 */
const VIEWBOX_H = 136;
const COL_X0 = 433;
const COL_W = 83;
const BOX_W = 80;
const RIGHT_BASE_X = 432;
const RIGHT_W = 60;

const NAME_FONT = resolveFontFamily('Urbanist', 700);
const DIGIT_FONT = resolveFontFamily('Urbanist', 800);
const NAME_SIZE = 25;
const DIGIT_SIZE = 30;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  // Declared by the registry but never read by the web component — its row
  // gradient hardcodes these navies. Carried so the palettes match exactly.
  c1: '#050e3c',
  c2: '#3a9aff',
  c3: '#ffffff',
  c4: '#ffffff',
  c5: '#031143',
  c6: '#ffffff',
};

const COLOR_LABELS = {
  c1: 'Panel Background',
  c2: 'Score Box Background',
  c3: 'Name Text',
  c4: 'Score Text',
  c5: 'Right Panel Background',
  c6: 'Right Panel Text',
};

const COLOR_GROUPS = {
  Panel: ['c1', 'c2'],
  Text: ['c3', 'c4'],
  'Right Panel': ['c5', 'c6'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

// The shuttlecock glyph marking the serving row, at its fixed x in the art.
const SHUTTLE_ROW1 =
  'M400.4 20.666a2.325 2.325 0 0 0-2.253 2.4c.013.32.08.627.213.933l.387.854a.327.327 0 0 1-.227.413c-.12.067-.253 0-.347-.107l-.56-.733a2.38 2.38 0 0 0-1.813-.92 2.337 2.337 0 0 0-2.387 2.28c-.013.56.174 1.093.52 1.547l.56.666h.014c.106.174.066.387-.08.494a.3.3 0 0 1-.387 0l-.707-.56c-.453-.347-1-.534-1.546-.52a2.337 2.337 0 0 0-2.28 2.386 2.38 2.38 0 0 0 .92 1.814l.76.586c.146.134.146.347-.014.467a.31.31 0 0 1-.346.067h-.014l-.813-.374c-.307-.12-.613-.2-.933-.213a2.336 2.336 0 0 0-2.4 2.267c0 .96.533 1.84 1.413 2.213l15.187 6.76 6.12-6.12-6.76-15.187a2.34 2.34 0 0 0-2.227-1.413m1.107 5.467a1.345 1.345 0 0 1 1.28.813l4.066 9.12-5.266-5.253-1.24-2.814c-.4-.84.213-1.84 1.16-1.866m-4.374 3.666c.36 0 .694.134.947.4l6.413 6.414c.534.506.547 1.346.04 1.88-.533.533-1.36.546-1.92 0l-6.413-6.414a1.33 1.33 0 0 1-.409-.934 1.32 1.32 0 0 1 .382-.946c.254-.266.6-.4.96-.4m-3.626 4.427c.173 0 .36.053.493.12l2.84 1.253 5.253 5.254-9.146-4.067c-1.36-.587-.907-2.6.56-2.56m17.533 5.16-5.653 5.653 1.133 1.134a4.03 4.03 0 0 0 3.853 1.026 4.03 4.03 0 0 0 2.827-2.826 4.03 4.03 0 0 0-1.027-3.854z';
const SHUTTLE_ROW2 =
  'M400.4 89.666a2.325 2.325 0 0 0-2.253 2.4c.013.32.08.627.213.933l.387.854a.327.327 0 0 1-.227.413c-.12.067-.253 0-.347-.107l-.56-.733a2.38 2.38 0 0 0-1.813-.92 2.337 2.337 0 0 0-2.387 2.28c-.013.56.174 1.093.52 1.547l.56.666h.014c.106.174.066.387-.08.494a.3.3 0 0 1-.387 0l-.707-.56c-.453-.347-1-.534-1.546-.52a2.337 2.337 0 0 0-2.28 2.386 2.38 2.38 0 0 0 .92 1.814l.76.586c.146.134.146.347-.014.467a.305.305 0 0 1-.346.067h-.014l-.813-.374c-.307-.12-.613-.2-.933-.213a2.336 2.336 0 0 0-2.4 2.267c0 .96.533 1.84 1.413 2.213l15.187 6.76 6.12-6.12-6.76-15.187a2.34 2.34 0 0 0-2.227-1.413m1.107 5.467a1.345 1.345 0 0 1 1.28.813l4.066 9.12-5.266-5.253-1.24-2.814c-.4-.84.213-1.84 1.16-1.866m-4.374 3.666c.36 0 .694.134.947.4l6.413 6.414c.534.506.547 1.346.04 1.88-.533.533-1.36.546-1.92 0l-6.413-6.414a1.314 1.314 0 0 1-.027-1.88c.254-.266.6-.4.96-.4m-3.626 4.427c.173 0 .36.053.493.12l2.84 1.253 5.253 5.254-9.146-4.067c-1.36-.587-.907-2.6.56-2.56m17.533 5.16-5.653 5.653 1.133 1.134a4.03 4.03 0 0 0 3.853 1.026 4.03 4.03 0 0 0 2.827-2.826 4.03 4.03 0 0 0-1.027-3.854z';

const BadmintonScoreboard3 = forwardRef(function BadmintonScoreboard3(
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
  const rightShift = visibleCount * COL_W;
  const rightX = RIGHT_BASE_X + rightShift;

  const vbWidth = RIGHT_BASE_X + colCount * COL_W + (matchOver ? 4 : RIGHT_W + 4);
  const height = (width * VIEWBOX_H) / vbWidth;

  const digit = (x, y, fill, value) => (
    <SvgText x={x} y={y} fill={fill} fontFamily={DIGIT_FONT} fontSize={DIGIT_SIZE} textAnchor="middle">
      {String(value)}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${vbWidth} ${VIEWBOX_H}`}>
          <Defs>
            <LinearGradient id="bs3-r1" gradientUnits="userSpaceOnUse" x1={0} y1={66} x2={0} y2={0}>
              <Stop offset={0} stopColor="#050e3c" />
              <Stop offset={0.495} stopColor="#003a89" />
              <Stop offset={1} stopColor="#050e3c" />
            </LinearGradient>
            <LinearGradient id="bs3-r2" gradientUnits="userSpaceOnUse" x1={0} y1={135} x2={0} y2={69}>
              <Stop offset={0} stopColor="#050e3c" />
              <Stop offset={0.495} stopColor="#003a89" />
              <Stop offset={1} stopColor="#050e3c" />
            </LinearGradient>
          </Defs>

          {/* Rows: fixed left plate plus the extension the boxes sit on */}
          <Path d={`M0 0h${RIGHT_BASE_X + rightShift}v66H0z`} fill="url(#bs3-r1)" />
          <Path d={`M0 69h${RIGHT_BASE_X + rightShift}v66H0z`} fill="url(#bs3-r2)" />

          <Crest mark={flagA || logoA} x={5} y={5} size={56} />
          <Crest mark={flagB || logoB} x={5} y={74} size={56} />

          <SvgText x={99.257} y={41.75} fill={c.c3} fontFamily={NAME_FONT} fontSize={NAME_SIZE}>
            {teamA}
          </SvgText>
          <SvgText x={99.11} y={110.75} fill={c.c3} fontFamily={NAME_FONT} fontSize={NAME_SIZE}>
            {teamB}
          </SvgText>

          {/* One box per completed game */}
          {history.map((col, i) => {
            const x = COL_X0 + i * COL_W;
            const cx = x + BOX_W / 2;
            return (
              <React.Fragment key={i}>
                <Path d={`M${x} 3h${BOX_W}v60h-${BOX_W}z`} fill={c.c2} />
                <Path d={`M${x} 72h${BOX_W}v60h-${BOX_W}z`} fill={c.c2} />
                {digit(cx, 43.5, c.c4, col.a)}
                {digit(cx, 112.5, c.c4, col.b)}
              </React.Fragment>
            );
          })}

          {/* Shuttlecock on the serving row */}
          {servingTeam ? (
            <Path d={servingTeam === 'A' ? SHUTTLE_ROW1 : SHUTTLE_ROW2} fill={c.c3} />
          ) : null}

          {/* Right panel — the live rally score */}
          {matchOver ? null : (
            <>
              <Path d={`M${rightX} 0h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c5} />
              <Path d={`M${rightX} 69h${RIGHT_W}v66h-${RIGHT_W}z`} fill={c.c5} />
              {digit(rightX + RIGHT_W / 2, 43.5, c.c6, pointsA)}
              {digit(rightX + RIGHT_W / 2, 112.5, c.c6, pointsB)}
            </>
          )}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default BadmintonScoreboard3;
