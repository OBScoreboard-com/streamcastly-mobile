import React, {forwardRef} from 'react';
import Svg, {Path, Rect, Circle, Text as SvgText} from 'react-native-svg';
import {View} from 'react-native';
import {AnimatedEntrance} from '../overlays/anim';
import {Crest, mergeColors, toWebPointLabel} from './webBoardKit';

/**
 * TennisBlueWhiteScoreboard — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/tennis-blue-white-scoreboard-svg.tsx).
 *
 * Layout (viewBox 1386.72 × 343.22): a light rounded board carrying two rows of
 * rounded cells — name | sets(799.75) | games(966.56) | points(1132.91) — with
 * a notice pill floating above it.
 */
const VIEWBOX_W = 1386.72;
const VIEWBOX_H = 343.22;
const ASPECT = VIEWBOX_W / VIEWBOX_H;

const FONT = 'Roboto-Medium';
const FONT_SIZE = 90;
const NOTICE_FONT_SIZE = 55.32;

// Cell geometry, shared by both rows.
const CELL_H = 114.58;
const ROW_A_Y = 88.96;
const ROW_B_Y = 216.65;
const NAME_W = 767.35;
const SETS_X = 799.75;
const GAMES_X = 966.56;
const POINTS_X = 1132.91;
const SCORE_W = 152.46;
const POINTS_W = 241.79;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#e6e7e8',
  c2: '#000000',
  c3: '#0062a2',
  c4: '#ffffff',
  c5: '#ffffff',
  c6: '#0062a2',
  c7: '#000000',
  c13: '#0062a2',
  c14: '#ffffff',
  c15: '#ffffff',
  c16: '#0062a2',
  c17: '#ffffff',
  c18: '#ffffff',
};

const COLOR_LABELS = {
  c1: 'Notice Background',
  c2: 'Notice Text',
  c3: 'Player A Background',
  c4: 'Player A Text',
  c5: 'Sets Background',
  c6: 'Games Text',
  c7: 'Sets Text',
  c13: 'Player B Background',
  c14: 'Player B Text',
  c15: 'Games Background',
  c16: 'Points Background',
  c17: 'Points Text',
  c18: 'Server Indicator',
};

const COLOR_GROUPS = {
  Notice: ['c1', 'c2'],
  'Player A': ['c3', 'c4'],
  'Player B': ['c13', 'c14'],
  Sets: ['c5', 'c7'],
  Games: ['c15', 'c6'],
  Points: ['c16', 'c17'],
  Indicator: ['c18'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const TennisBlueWhiteScoreboard = forwardRef(function TennisBlueWhiteScoreboard(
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
    flagA = null,
    flagB = null,
    logoA = null,
    logoB = null,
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

  // The web's fallback chain, preserved.
  const playerBBackground = c.c13 ?? c.c3;
  const playerBText = c.c14 ?? c.c4;
  const gamesBackground = c.c15 ?? c.c5;
  const pointsBackground = c.c16 ?? c.c3;
  const pointsText = c.c17 ?? c.c4;
  const indicatorColor = c.c18 ?? c.c4;

  const noticeVisible = showNotice && !!notice;
  const text = (x, y, fill, value, anchor) => (
    <SvgText x={x} y={y} fill={fill} fontFamily={FONT} fontSize={FONT_SIZE} textAnchor={anchor}>
      {value}
    </SvgText>
  );
  const cell = (x, y, w, fill, rx = 4.44) => (
    <Rect x={x} y={y} width={w} height={CELL_H} rx={rx} ry={rx} fill={fill} />
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          {noticeVisible ? (
            <>
              <Rect width={509.71} height={101.59} rx={7.14} ry={7.14} fill={c.c1} />
              <SvgText x={114.02} y={65.56} fill={c.c2} fontFamily={FONT} fontSize={NOTICE_FONT_SIZE}>
                {notice}
              </SvgText>
            </>
          ) : null}

          {/* Rounded board plate — the web paints this with the SAME slot as the
              notice (c1), which is why that slot is labelled "Notice Background"
              yet tints the whole board. */}
          <Path
            d="M13.68 76.59h1359.36c7.55 0 13.68 6.13 13.68 13.68v245.92c0 3.88-3.15 7.03-7.03 7.03H13.68C6.13 343.22 0 337.09 0 329.54V90.28C0 82.73 6.13 76.6 13.68 76.6Z"
            fill={c.c1}
          />

          {/* Row A */}
          {cell(18.6, ROW_A_Y, NAME_W, c.c3)}
          {cell(SETS_X, ROW_A_Y, SCORE_W, c.c5)}
          {cell(GAMES_X, ROW_A_Y, SCORE_W, gamesBackground)}
          {cell(POINTS_X, ROW_A_Y, POINTS_W, pointsBackground)}

          {/* Row B */}
          {cell(18.6, ROW_B_Y, NAME_W, playerBBackground, 4.46)}
          {cell(SETS_X, ROW_B_Y, SCORE_W, c.c5)}
          {cell(GAMES_X, ROW_B_Y, SCORE_W, gamesBackground)}
          {cell(POINTS_X, ROW_B_Y, POINTS_W, pointsBackground)}

          <Crest mark={flagA || logoA} x={40} y={101.25} size={90} />
          <Crest mark={flagB || logoB} x={40} y={229.94} size={90} />

          {/* Names */}
          {text(150, 179.81, c.c4, teamA)}
          {text(150, 307, playerBText, teamB)}

          {/* Sets and games — start-anchored, each row nudged in the art */}
          {text(849.92, 179.81, c.c7, String(setsA))}
          {text(849.85, 307, c.c7, String(setsB))}
          {text(1016.7, 180.71, c.c6, String(gamesA))}
          {text(1016.73, 307, c.c6, String(gamesB))}

          {/* Points — centred */}
          {text(1255, 181.61, pointsText, toWebPointLabel(pointsA), 'middle')}
          {text(1255, 307, pointsText, toWebPointLabel(pointsB), 'middle')}

          {/* Serve dot */}
          {servingTeam ? (
            <Circle cx={744.89} cy={servingTeam === 'A' ? 146.25 : 274.94} r={11.34} fill={indicatorColor} />
          ) : null}
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default TennisBlueWhiteScoreboard;
