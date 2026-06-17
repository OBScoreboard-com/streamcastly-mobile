import React, {forwardRef} from 'react';
import {View, StyleSheet, Platform} from 'react-native';
import Svg, {Path, Rect, Text as SvgText, Circle} from 'react-native-svg';

/**
 * CourtBlue — blue/grey two-row template with two score columns.
 * 2 columns: games (left) + points (right). Sets are not displayed.
 */
const VIEWBOX_W = 629.09;
const VIEWBOX_H = 98.96;
const ASPECT = VIEWBOX_W / VIEWBOX_H;
// Roboto is Android's system default; iOS uses Helvetica. Without this split,
// iOS would log "Unrecognized font family 'Roboto'" on every render.
const FONT = Platform.select({ios: 'Helvetica Neue', android: 'Roboto', default: 'sans-serif'});

const NAME_MAX_WIDTH = 296;
const NAME_SQUEEZE_AT = 18;
const NAME_HARD_CAP = 24;

function fitName(name) {
  if (!name) return {text: '', squeeze: false};
  if (name.length > NAME_HARD_CAP) {
    return {text: name.slice(0, NAME_HARD_CAP - 1) + '…', squeeze: true};
  }
  return {text: name, squeeze: name.length > NAME_SQUEEZE_AT};
}

// Point cell is ~36px after padding. "Deuce" / "Advantage" overflow it at the
// 25.95 px font size. textLength compression is unreliable under the New Arch
// SVG renderer, so for long word-points we ALSO drop the font size — which
// reliably keeps them inside the cell. Digits / "Ad" render at natural size.
const POINT_CELL_TEXT_WIDTH = 36;
const pointFit = pts =>
  String(pts).length > 3
    ? {fontSize: 13, textLength: POINT_CELL_TEXT_WIDTH, lengthAdjust: 'spacingAndGlyphs'}
    : {};

const CourtBlue = forwardRef(function CourtBlue(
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
  const serverCy =
    servingTeam === 'A' ? 42.17 : servingTeam === 'B' ? 78.99 : null;
  const a = fitName(teamA);
  const b = fitName(teamB);
  const sq = squeeze =>
    squeeze
      ? {textLength: NAME_MAX_WIDTH, lengthAdjust: 'spacingAndGlyphs'}
      : {};

  return (
    <View ref={ref} style={[styles.container, {width, height}]} collapsable={false}>
      <Svg width={width} height={height} viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}>
        <Path
          d="M322.49 22.08 h101.1 c1.36 0 2.46 1.77 2.46 3.94v70.92c0 1.12-.57 2.03-1.26 2.03 H200.00 c-1.36 0-2.46-1.77-2.46-3.94v-69c0-2.18 1.1-3.94 2.46-3.94Z"
          fill="#e6e7e7"
        />
        <Path
          d="M2.27 22.08h326.05c1.26 0 2.27 1.77 2.27 3.94v70.92c0 1.12-.52 2.03-1.17 2.03H2.27C1.01 98.97 0 97.2 0 95.03v-69c0-2.18 1.02-3.94 2.27-3.94Z"
          fill="#e6e7e7"
        />

        <Rect x="5.36" y="25.65" width="321.26" height="33.04" rx="1.28" ry="1.28" fill="#0162a2" />
        <SvgText x="11.74" y="51.85" fill="#fff" fontFamily={FONT} fontWeight="900" fontSize="25.95" {...sq(a.squeeze)}>
          {a.text}
        </SvgText>

        <Rect x="5.36" y="62.47" width="321.26" height="33.04" rx="1.29" ry="1.29" fill="#0162a2" />
        <SvgText x="13.14" y="89.36" fill="#fff" fontFamily={FONT} fontWeight="900" fontSize="25.95" {...sq(b.squeeze)}>
          {b.text}
        </SvgText>

        <Rect x="330.6" y="25.65" width="43.96" height="33.04" rx="1.28" ry="1.28" fill="#fff" />
        <SvgText x="352" y="51.85" fill="#0062a2" fontFamily={FONT} fontWeight="900" fontSize="25.95" textAnchor="middle">
          {String(gamesA)}
        </SvgText>
        <Rect x="330.6" y="62.47" width="43.96" height="33.04" rx="1.28" ry="1.28" fill="#fff" />
        <SvgText x="352" y="89.36" fill="#0062a2" fontFamily={FONT} fontWeight="900" fontSize="25.95" textAnchor="middle">
          {String(gamesB)}
        </SvgText>

        <Rect x="378.7" y="25.65" width="43.96" height="33.04" rx="1.28" ry="1.28" fill="#fff" />
        <SvgText x="400.1" y="51.85" fill="#0062a2" fontFamily={FONT} fontWeight="900" fontSize="25.95" textAnchor="middle" {...pointFit(pointsA)}>
          {String(pointsA)}
        </SvgText>
        <Rect x="378.7" y="62.47" width="43.96" height="33.04" rx="1.28" ry="1.28" fill="#fff" />
        <SvgText x="400.1" y="89.36" fill="#0062a2" fontFamily={FONT} fontWeight="900" fontSize="25.95" textAnchor="middle" {...pointFit(pointsB)}>
          {String(pointsB)}
        </SvgText>

        {serverCy !== null && <Circle cx="314.78" cy={serverCy} r="3.27" fill="#fff" />}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {backgroundColor: 'transparent'},
});

export default CourtBlue;
