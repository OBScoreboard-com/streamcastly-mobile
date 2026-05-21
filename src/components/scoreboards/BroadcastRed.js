import React, {forwardRef} from 'react';
import {View, StyleSheet, Platform} from 'react-native';
import Svg, {Rect, Text as SvgText, Path, Circle} from 'react-native-svg';

/**
 * BroadcastRed — TV broadcast lower-third look. Red brand block with LIVE dot
 * on the left, light name strips, dark points column. Arrow indicates server.
 * Two columns: games + points (sets not displayed).
 */
const VIEWBOX_W = 700;
const VIEWBOX_H = 110;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
const FONT = Platform.select({ios: 'Helvetica Neue', android: 'Roboto', default: 'sans-serif'});

const NAME_MAX_WIDTH = 360;
const NAME_SQUEEZE_AT = 20;
const NAME_HARD_CAP = 26;

function fitName(name) {
  if (!name) return {text: '', squeeze: false};
  if (name.length > NAME_HARD_CAP) {
    return {text: name.slice(0, NAME_HARD_CAP - 1) + '…', squeeze: true};
  }
  return {text: name, squeeze: name.length > NAME_SQUEEZE_AT};
}

// 160px cell with 28px font — "Deuce" barely fits. Compress > 3 chars.
const POINT_CELL_TEXT_WIDTH = 140;
const pointFit = pts =>
  String(pts).length > 3
    ? {textLength: POINT_CELL_TEXT_WIDTH, lengthAdjust: 'spacingAndGlyphs'}
    : {};

const BroadcastRed = forwardRef(function BroadcastRed(
  {
    teamA = 'TEAM A',
    teamB = 'TEAM B',
    pointsA = 0,
    pointsB = 0,
    gamesA = 0,
    gamesB = 0,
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
        {/* Red brand block */}
        <Rect x="0" y="10" width="80" height="90" rx="3" fill="#cc0000" />
        <SvgText
          x="40"
          y="42"
          fill="#fff"
          fontFamily={FONT}
          fontWeight="900"
          fontSize="14"
          letterSpacing="1.5"
          textAnchor="middle"
        >
          PADEL
        </SvgText>
        <Circle cx="40" cy="68" r="8" fill="#fff" />
        <SvgText
          x="40"
          y="92"
          fill="#fff"
          fontFamily={FONT}
          fontWeight="900"
          fontSize="11"
          letterSpacing="1"
          textAnchor="middle"
        >
          LIVE
        </SvgText>

        {/* Team A name strip */}
        <Rect x="80" y="10" width="380" height="45" fill="#fff" />
        <SvgText
          x="100"
          y="42"
          fill="#0d0d0d"
          fontFamily={FONT}
          fontWeight="900"
          fontSize="22"
          {...sq(a.squeeze)}
        >
          {a.text}
        </SvgText>
        {servingTeam === 'A' && (
          <Path d="M85 32 L94 22 L94 42 Z" fill="#cc0000" />
        )}

        {/* Team B name strip */}
        <Rect x="80" y="55" width="380" height="45" fill="#f0f0f0" />
        <SvgText
          x="100"
          y="87"
          fill="#0d0d0d"
          fontFamily={FONT}
          fontWeight="900"
          fontSize="22"
          {...sq(b.squeeze)}
        >
          {b.text}
        </SvgText>
        {servingTeam === 'B' && (
          <Path d="M85 78 L94 67 L94 88 Z" fill="#cc0000" />
        )}

        {/* Games column */}
        <Rect x="460" y="10" width="80" height="45" fill="#cc0000" />
        <SvgText x="500" y="42" fill="#fff" fontFamily={FONT} fontWeight="900" fontSize="24" textAnchor="middle">
          {String(gamesA)}
        </SvgText>
        <Rect x="460" y="55" width="80" height="45" fill="#a30000" />
        <SvgText x="500" y="87" fill="#fff" fontFamily={FONT} fontWeight="900" fontSize="24" textAnchor="middle">
          {String(gamesB)}
        </SvgText>

        {/* Points column */}
        <Rect x="540" y="10" width="160" height="45" fill="#0d0d0d" />
        <SvgText x="620" y="44" fill="#fff" fontFamily={FONT} fontWeight="900" fontSize="28" textAnchor="middle" {...pointFit(pointsA)}>
          {String(pointsA)}
        </SvgText>
        <Rect x="540" y="55" width="160" height="45" fill="#1a1a1a" />
        <SvgText x="620" y="89" fill="#fff" fontFamily={FONT} fontWeight="900" fontSize="28" textAnchor="middle" {...pointFit(pointsB)}>
          {String(pointsB)}
        </SvgText>
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {backgroundColor: 'transparent'},
});

export default BroadcastRed;
