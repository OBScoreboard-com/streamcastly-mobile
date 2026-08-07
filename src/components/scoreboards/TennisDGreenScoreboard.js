import React, {forwardRef} from 'react';
import Svg, {Path, Rect, Ellipse, Text as SvgText} from 'react-native-svg';
import {View} from 'react-native';
import {AnimatedEntrance} from '../overlays/anim';
import {Crest, mergeColors, toWebPointLabel} from './webBoardKit';

/**
 * TennisDGreenScoreboard — port of the web overlay of the same name
 * (OBScoreboard_Frontend/lib/_svgs/tennis-d-green-scoreboard-svg.tsx).
 *
 * Layout (viewBox 1210.38 × 264.83):
 *   y 0–52.77       notice banner (left 368.62px)
 *   y 52.77–160.28  player A row | sets(826.02) | games(937.94) | points(1049.86)
 *   y 160.28–264.83 player B row
 */
const VIEWBOX_W = 1210.38;
const VIEWBOX_H = 264.83;
const ASPECT = VIEWBOX_W / VIEWBOX_H;

// The web's `.cls-5/.cls-8/.cls-9` rule: 73.63px Roboto-Medium.
const FONT = 'Roboto-Medium';
const FONT_SIZE = 73.63;
const NOTICE_FONT_SIZE = 44.18;

/** Colour slots lifted from the web registry entry (lib/games.ts). */
const DEFAULT_COLORS = {
  c1: '#0c7880',
  c2: '#e7ec9d',
  c3: '#004553',
  c4: '#ffffff',
  c5: '#ffffff',
  c6: '#ffffff',
  c7: '#003b3e',
  c8: '#004553',
  c9: '#ffffff',
  c10: '#0c7880',
  c11: '#ffffff',
  c12: '#004553',
  c13: '#e7ec9d',
};

const COLOR_LABELS = {
  c1: 'Notice Background',
  c2: 'Points Text',
  c3: 'Player A Background',
  c4: 'Player A Text',
  c5: 'Sets Text',
  c6: 'Games Text',
  c7: 'Points Background',
  c8: 'Player B Background',
  c9: 'Player B Text',
  c10: 'Games Background',
  c11: 'Notice Text',
  c12: 'Sets Background',
  c13: 'Server Indicator',
};

const COLOR_GROUPS = {
  Notice: ['c1', 'c11'],
  'Player A': ['c3', 'c4'],
  'Player B': ['c8', 'c9'],
  Sets: ['c12', 'c5'],
  Games: ['c10', 'c6'],
  Points: ['c7', 'c2'],
  Indicator: ['c13'],
};

export const colorSlots = {
  defaultColor: DEFAULT_COLORS,
  colorLabels: COLOR_LABELS,
  colorGroups: COLOR_GROUPS,
};

const TennisDGreenScoreboard = forwardRef(function TennisDGreenScoreboard(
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
  const noticeText = c.c11 ?? c.c6;
  const playerBBackground = c.c8 ?? c.c3;
  const playerBText = c.c9 ?? c.c4;
  const setsBackground = c.c12 ?? c.c3;
  const gamesBackground = c.c10 ?? c.c1;
  const indicatorColor = c.c13 ?? c.c2;

  const noticeVisible = showNotice && !!notice;
  const text = (x, y, fill, value, anchor) => (
    <SvgText
      x={x}
      y={y}
      fill={fill}
      fontFamily={FONT}
      fontSize={FONT_SIZE}
      textAnchor={anchor}>
      {value}
    </SvgText>
  );

  return (
    <AnimatedEntrance enabled={animated} from="left" style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
          {noticeVisible ? (
            <>
              <Path d="M0 0h368.62v52.77H0z" fill={c.c1} />
              <SvgText
                x={76.97}
                y={42.6}
                fill={noticeText}
                fontFamily={FONT}
                fontSize={NOTICE_FONT_SIZE}>
                {notice}
              </SvgText>
            </>
          ) : null}

          {/* Rows */}
          <Rect x={0} y={52.77} width={1210.38} height={107.51} fill={c.c3} />
          <Rect x={0} y={160.28} width={1210.38} height={104.55} fill={playerBBackground} />

          {/* Score columns */}
          <Rect x={826.02} y={52.77} width={111.92} height={212.06} fill={setsBackground} />
          <Path d="M937.94 52.77h111.92v212.06H937.94z" fill={gamesBackground} />
          <Path d="M1049.86 52.77h160.52v212.06h-160.52z" fill={c.c7} />

          <Crest mark={flagA || logoA} x={20} y={62} size={88} />
          <Crest mark={flagB || logoB} x={20} y={168} size={88} />

          {/* Names */}
          {text(120, 139.24, c.c4, teamA)}
          {text(120, 240.86, playerBText, teamB)}

          {/* Sets and games — start-anchored, each row nudged slightly in the art */}
          {text(834.12, 137.45, c.c5, String(setsA))}
          {text(835.85, 239.06, c.c5, String(setsB))}
          {text(971.51, 138.11, c.c6, String(gamesA))}
          {text(970.04, 239.06, c.c6, String(gamesB))}

          {/* Points — centred */}
          {text(1130, 138.35, c.c2, toWebPointLabel(pointsA), 'middle')}
          {text(1130, 239.96, c.c2, toWebPointLabel(pointsB), 'middle')}

          {/* Serve dot — an ellipse in the source, not a circle */}
          {servingTeam ? (
            <Ellipse
              cx={795.03}
              cy={servingTeam === 'A' ? 111 : 214}
              rx={14.39}
              ry={15.13}
              fill={indicatorColor}
            />
          ) : null}

          {/* Barely-there hairline between the rows (opacity .04 in the art) */}
          <Path d="M1.39 160.28h1208.99" stroke="#ffffff" strokeMiterlimit={10} opacity={0.04} fill="none" />
        </Svg>
      </View>
    </AnimatedEntrance>
  );
});

export default TennisDGreenScoreboard;
