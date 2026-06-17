import React, {forwardRef} from 'react';
import {View, StyleSheet, Platform} from 'react-native';
import Svg, {Rect, Text as SvgText, Circle} from 'react-native-svg';

/**
 * ClubMinimal — light, soft padel-club look. White card with green accents,
 * pill-shaped name areas, server dot. Two columns: games + points.
 */
const VIEWBOX_W = 540;
const VIEWBOX_H = 110;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
const FONT = Platform.select({ios: 'Helvetica Neue', android: 'Roboto', default: 'sans-serif'});

const NAME_MAX_WIDTH = 320;
const NAME_SQUEEZE_AT = 18;
const NAME_HARD_CAP = 24;

function fitName(name) {
  if (!name) return {text: '', squeeze: false};
  if (name.length > NAME_HARD_CAP) {
    return {text: name.slice(0, NAME_HARD_CAP - 1) + '…', squeeze: true};
  }
  return {text: name, squeeze: name.length > NAME_SQUEEZE_AT};
}

// Narrow 64px pill, 22px font — "Deuce" needs compression. textLength is
// unreliable under the New Arch SVG renderer, so we also drop the font size
// for long word-points to reliably keep them inside the pill.
const POINT_CELL_TEXT_WIDTH = 54;
const pointFit = pts =>
  String(pts).length > 3
    ? {fontSize: 15, textLength: POINT_CELL_TEXT_WIDTH, lengthAdjust: 'spacingAndGlyphs'}
    : {};

const ClubMinimal = forwardRef(function ClubMinimal(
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
  const nameOffsetA = servingTeam === 'A' ? 50 : 28;
  const nameOffsetB = servingTeam === 'B' ? 50 : 28;

  return (
    <View ref={ref} style={[styles.container, {width, height}]} collapsable={false}>
      <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
        {/* Soft card background */}
        <Rect x="0" y="0" width={VIEWBOX_W} height={VIEWBOX_H} rx="14" fill="#ffffff" />
        <Rect x="0" y="0" width="6" height={VIEWBOX_H} fill="#2e7d32" />

        {/* Team A pill */}
        <Rect x="14" y="14" width="380" height="36" rx="18" fill="#f1f8e9" stroke="#2e7d32" strokeWidth="1.5" />
        {servingTeam === 'A' && <Circle cx="32" cy="32" r="5" fill="#2e7d32" />}
        <SvgText
          x={nameOffsetA}
          y="38"
          fill="#1b5e20"
          fontFamily={FONT}
          fontWeight="700"
          fontSize="18"
          {...sq(a.squeeze)}
        >
          {a.text}
        </SvgText>

        {/* Team B pill */}
        <Rect x="14" y="60" width="380" height="36" rx="18" fill="#f1f8e9" stroke="#2e7d32" strokeWidth="1.5" />
        {servingTeam === 'B' && <Circle cx="32" cy="78" r="5" fill="#2e7d32" />}
        <SvgText
          x={nameOffsetB}
          y="84"
          fill="#1b5e20"
          fontFamily={FONT}
          fontWeight="700"
          fontSize="18"
          {...sq(b.squeeze)}
        >
          {b.text}
        </SvgText>

        {/* Games column (small) */}
        <Rect x="402" y="14" width="50" height="36" rx="6" fill="#e8f5e9" />
        <SvgText x="427" y="38" fill="#1b5e20" fontFamily={FONT} fontWeight="700" fontSize="18" textAnchor="middle">
          {String(gamesA)}
        </SvgText>
        <Rect x="402" y="60" width="50" height="36" rx="6" fill="#e8f5e9" />
        <SvgText x="427" y="84" fill="#1b5e20" fontFamily={FONT} fontWeight="700" fontSize="18" textAnchor="middle">
          {String(gamesB)}
        </SvgText>

        {/* Points column (big, brand colour) */}
        <Rect x="462" y="14" width="64" height="36" rx="6" fill="#2e7d32" />
        <SvgText x="494" y="40" fill="#fff" fontFamily={FONT} fontWeight="900" fontSize="22" textAnchor="middle" {...pointFit(pointsA)}>
          {String(pointsA)}
        </SvgText>
        <Rect x="462" y="60" width="64" height="36" rx="6" fill="#2e7d32" />
        <SvgText x="494" y="86" fill="#fff" fontFamily={FONT} fontWeight="900" fontSize="22" textAnchor="middle" {...pointFit(pointsB)}>
          {String(pointsB)}
        </SvgText>
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {backgroundColor: 'transparent'},
});

export default ClubMinimal;
