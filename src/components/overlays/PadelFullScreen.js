import React, {forwardRef, useMemo} from 'react';
import {View, Text, Image, StyleSheet} from 'react-native';
import SvgArt, {setTspan} from './SvgArt';
import art from '../../assets/overlays/common/padelFullScreenLite';
import {FONT_FAMILY} from '../../theme/fonts';
import {AnimatedEntrance} from './anim';

/**
 * PadelFullScreen — the full-screen padel scoreboard (1920×1080), rendered
 * edge-to-edge over the camera. Live match values are swapped into the SVG's
 * <text> nodes and a serve ball is drawn next to the serving team.
 *
 * Lightweight by design: the art (`padelFullScreenLite`) ships with NO embedded
 * raster images — its three Figma base64 PNGs (two sponsors + a flag, ~700KB,
 * one of them 3840×2160) were stripped out. The sponsor/flag boxes are filled by
 * the user's own assets via native <Image> overlays; empty boxes show a small
 * placeholder. So nothing heavy is parsed or decoded on the JS thread, and the
 * board stays smooth when added and while scoring.
 *
 * Live values arrive as the normalised board props (via OverlayStackCanvas →
 * buildScoreboardProps): teamA/teamB names, sets [{a,b}], pointsA/pointsB,
 * servingTeam. Sponsor/flag assets come from the *Override fields (Media Library)
 * or the team data (flagA/flagB, sponsors[]).
 */

// Blank the SVG's embedded match-clock tspan so the RN Text clock sits on top.
const CLEAN_ART = art.replace('<tspan x="823.309" y="133">06:24</tspan>', '<tspan x="823.309" y="133"></tspan>');

// Split a team name into the board's two stacked lines.
function nameLines(name) {
  const s = String(name ?? '').trim();
  const i = s.indexOf('/');
  if (i === -1) return [s, ''];
  return [`${s.slice(0, i).trim()} /`, s.slice(i + 1).trim()];
}

// Set-column tspan coordinates (Team A row / Team B row).
const SET_X_A = ['954.112', '1135.8', '1337.3'];
const SET_X_B = ['954.112', '1146.3', '1358.3'];

// Draw the serve ball just left of the serving team's points pill.
function injectServeBall(servingTeam) {
  if (servingTeam !== 'A' && servingTeam !== 'B') return s => s;
  const cy = servingTeam === 'A' ? 421 : 694;
  const ball = `<circle cx="1486" cy="${cy}" r="26" fill="#ccff33" stroke="#fff" stroke-width="5"/>`;
  return s => s.replace('</svg>', `${ball}</svg>`);
}

// Image boxes in 1920×1080 art space: [x, y, w, h, resizeMode, placeholder].
const FLAG_A_BOX = [120, 352.5, 210, 131, 'cover', 'FLAG'];
const FLAG_B_BOX = [120, 620, 213, 142, 'cover', 'FLAG'];
const SPONSOR_L_BOX = [75, 890, 401, 169, 'contain', 'YOUR LOGO'];
const SPONSOR_R_BOX = [1411, 897, 509, 155, 'contain', 'YOUR LOGO'];

// One asset slot: the user's image, or a light placeholder prompting an upload.
function Slot({uri, box, scale}) {
  const [x, y, w, h, mode, label] = box;
  const frame = {left: x * scale, top: y * scale, width: w * scale, height: h * scale};
  if (uri) {
    return <Image source={{uri}} resizeMode={mode} style={[styles.absImg, frame]} />;
  }
  return (
    <View style={[styles.absImg, styles.placeholder, frame]}>
      <Text style={[styles.phText, {fontSize: Math.max(9, Math.round(h * scale * 0.16))}]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const PadelFullScreen = React.memo(
  forwardRef(function PadelFullScreen(
    {
      teamA = 'Shawn / Michele',
      teamB = 'Bieber / Joseph',
      sets = [],
      pointsA = '',
      pointsB = '',
      showPoints = true,
      servingTeam = null,
      clock = null,
      width = 1920,
      animated = true,
      flagAOverride = '',
      flagBOverride = '',
      sponsorLeftOverride = '',
      sponsorRightOverride = '',
      flagA = '',
      flagB = '',
      sponsors = [],
    },
    ref,
  ) {
    const setsHash = JSON.stringify(sets);

    // Text-only transforms — no images, so the SvgXml parse stays small and only
    // re-runs on a name/score/serve change.
    const transforms = useMemo(() => {
      const [a1, a2] = nameLines(teamA);
      const [b1, b2] = nameLines(teamB);
      const cell = (col, key) =>
        col && col[key] != null && col[key] !== '' ? String(col[key]) : '';

      const t = [
        setTspan('y="402"', a1),
        setTspan('y="487"', a2),
        setTspan('y="675"', b1),
        setTspan('y="760"', b2),
        setTspan('x="1615.27" y="456"', showPoints ? String(pointsA ?? '') : ''),
        setTspan('x="1615.27" y="729"', showPoints ? String(pointsB ?? '') : ''),
      ];
      for (let i = 0; i < 3; i++) {
        t.push(setTspan(`x="${SET_X_A[i]}" y="473"`, cell(sets[i], 'a')));
        t.push(setTspan(`x="${SET_X_B[i]}" y="746"`, cell(sets[i], 'b')));
      }
      t.push(injectServeBall(servingTeam));
      return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [teamA, teamB, setsHash, pointsA, pointsB, showPoints, servingTeam]);

    const scale = width / 1920;
    const displayClock = clock != null ? String(clock) : '06:24';

    const effFlagA = flagAOverride || flagA;
    const effFlagB = flagBOverride || flagB;
    const effSponsorLeft = sponsorLeftOverride || (sponsors && sponsors[0]) || '';
    const effSponsorRight = sponsorRightOverride || (sponsors && sponsors[1]) || '';

    const clockContainerStyle = useMemo(() => ({
      position: 'absolute',
      left: (1920 / 2 - 250) * scale,
      top: 52 * scale,
      width: 500 * scale,
      height: 100 * scale,
      justifyContent: 'center',
      alignItems: 'center',
    }), [scale]);

    const clockTextStyle = useMemo(() => ({
      color: '#ffffff',
      fontSize: 78 * scale,
      fontWeight: '700',
      textAlign: 'center',
    }), [scale]);

    return (
      <AnimatedEntrance enabled={animated} from="bottom" distance={24} style={{width}}>
        <View ref={ref} collapsable={false} style={[styles.wrap, {width, height: width * 0.5625}]}>
          <SvgArt xml={CLEAN_ART} width={width} transforms={transforms} />
          <Slot uri={effFlagA} box={FLAG_A_BOX} scale={scale} />
          <Slot uri={effFlagB} box={FLAG_B_BOX} scale={scale} />
          <Slot uri={effSponsorLeft} box={SPONSOR_L_BOX} scale={scale} />
          <Slot uri={effSponsorRight} box={SPONSOR_R_BOX} scale={scale} />
          <View style={clockContainerStyle}>
            <Text style={clockTextStyle}>{displayClock}</Text>
          </View>
        </View>
      </AnimatedEntrance>
    );
  }),
  (prevProps, nextProps) => {
    return (
      prevProps.clock === nextProps.clock &&
      prevProps.teamA === nextProps.teamA &&
      prevProps.teamB === nextProps.teamB &&
      prevProps.pointsA === nextProps.pointsA &&
      prevProps.pointsB === nextProps.pointsB &&
      prevProps.servingTeam === nextProps.servingTeam &&
      prevProps.flagAOverride === nextProps.flagAOverride &&
      prevProps.flagBOverride === nextProps.flagBOverride &&
      prevProps.sponsorLeftOverride === nextProps.sponsorLeftOverride &&
      prevProps.sponsorRightOverride === nextProps.sponsorRightOverride &&
      prevProps.flagA === nextProps.flagA &&
      prevProps.flagB === nextProps.flagB &&
      prevProps.width === nextProps.width &&
      prevProps.animated === nextProps.animated &&
      JSON.stringify(prevProps.sets) === JSON.stringify(nextProps.sets) &&
      JSON.stringify(prevProps.sponsors) === JSON.stringify(nextProps.sponsors)
    );
  }
);

const styles = StyleSheet.create({
  wrap: {backgroundColor: 'transparent', position: 'relative'},
  absImg: {position: 'absolute'},
  placeholder: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phText: {color: 'rgba(255,255,255,0.4)', fontFamily: FONT_FAMILY, fontWeight: '700', letterSpacing: 1},
});

export default PadelFullScreen;
