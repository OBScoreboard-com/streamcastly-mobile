import React, {forwardRef} from 'react';
import {View, StyleSheet, Platform} from 'react-native';
import Svg, {Rect, Text as SvgText, Circle} from 'react-native-svg';

/**
 * ClassicDark — ESPN-ticker style. Three columns: sets, games, points.
 * Black background, white name strips, yellow accent on the current point.
 */
const VIEWBOX_W = 700;
const VIEWBOX_H = 100;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
const FONT = Platform.select({ios: 'Helvetica Neue', android: 'Roboto', default: 'sans-serif'});

const NAME_MAX_WIDTH = 410;
const NAME_SQUEEZE_AT = 22;
const NAME_HARD_CAP = 28;

function fitName(name) {
  if (!name) return {text: '', squeeze: false};
  if (name.length > NAME_HARD_CAP) {
    return {text: name.slice(0, NAME_HARD_CAP - 1) + '…', squeeze: true};
  }
  return {text: name, squeeze: name.length > NAME_SQUEEZE_AT};
}

// Point cell is 120px wide. "Deuce" fits at 28px (5×~18 = ~90), but compress
// anything > 3 chars to keep visual rhythm with single/double-digit values.
const POINT_CELL_TEXT_WIDTH = 100;
const pointFit = pts =>
  String(pts).length > 3
    ? {textLength: POINT_CELL_TEXT_WIDTH, lengthAdjust: 'spacingAndGlyphs'}
    : {};

const ClassicDark = forwardRef(function ClassicDark(
  {
    teamA = 'TEAM A',
    teamB = 'TEAM B',
    pointsA = 0,
    pointsB = 0,
    gamesA = 0,
    gamesB = 0,
    setsA = 0,
    setsB = 0,
    servingTeam = null,
    width = 400,
  },
  ref,
) {
  const height = width / ASPECT;
  const a = fitName(teamA);
  const b = fitName(teamB);
  const sq = squeeze =>
    squeeze
      ? {textLength: NAME_MAX_WIDTH, lengthAdjust: 'spacingAndGlyphs'}
      : {};

  return (
    <View ref={ref} style={[styles.container, {width, height}]} collapsable={false}>
      <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
        {/* Card outline */}
        <Rect x="0" y="0" width={VIEWBOX_W} height={VIEWBOX_H} rx="6" fill="#0d0d0d" />

        {/* Team A row */}
        <Rect x="0" y="0" width="450" height="50" fill="#1a1a1a" />
        <SvgText
          x="22"
          y="33"
          fill="#fff"
          fontFamily={FONT}
          fontWeight="700"
          fontSize="22"
          {...sq(a.squeeze)}
        >
          {a.text}
        </SvgText>
        {servingTeam === 'A' && <Circle cx="11" cy="25" r="3.5" fill="#FFD700" />}

        {/* Team B row */}
        <Rect x="0" y="50" width="450" height="50" fill="#0d0d0d" />
        <SvgText
          x="22"
          y="83"
          fill="#fff"
          fontFamily={FONT}
          fontWeight="700"
          fontSize="22"
          {...sq(b.squeeze)}
        >
          {b.text}
        </SvgText>
        {servingTeam === 'B' && <Circle cx="11" cy="75" r="3.5" fill="#FFD700" />}

        {/* Sets column */}
        <Rect x="450" y="0" width="60" height="50" fill="#262626" />
        <SvgText x="480" y="35" fill="#bdbdbd" fontFamily={FONT} fontWeight="700" fontSize="22" textAnchor="middle">
          {String(setsA)}
        </SvgText>
        <Rect x="450" y="50" width="60" height="50" fill="#1a1a1a" />
        <SvgText x="480" y="85" fill="#bdbdbd" fontFamily={FONT} fontWeight="700" fontSize="22" textAnchor="middle">
          {String(setsB)}
        </SvgText>

        {/* Games column */}
        <Rect x="510" y="0" width="70" height="50" fill="#3a3a3a" />
        <SvgText x="545" y="35" fill="#fff" fontFamily={FONT} fontWeight="800" fontSize="24" textAnchor="middle">
          {String(gamesA)}
        </SvgText>
        <Rect x="510" y="50" width="70" height="50" fill="#2a2a2a" />
        <SvgText x="545" y="85" fill="#fff" fontFamily={FONT} fontWeight="800" fontSize="24" textAnchor="middle">
          {String(gamesB)}
        </SvgText>

        {/* Points column — yellow accent */}
        <Rect x="580" y="0" width="120" height="50" fill="#FFD700" />
        <SvgText x="640" y="36" fill="#000" fontFamily={FONT} fontWeight="900" fontSize="28" textAnchor="middle" {...pointFit(pointsA)}>
          {String(pointsA)}
        </SvgText>
        <Rect x="580" y="50" width="120" height="50" fill="#FFC107" />
        <SvgText x="640" y="86" fill="#000" fontFamily={FONT} fontWeight="900" fontSize="28" textAnchor="middle" {...pointFit(pointsB)}>
          {String(pointsB)}
        </SvgText>

        {/* Mid divider */}
        <Rect x="0" y="49" width={VIEWBOX_W} height="1" fill="#000" />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {backgroundColor: 'transparent'},
});

export default ClassicDark;
