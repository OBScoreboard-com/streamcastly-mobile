import React, {forwardRef, useMemo} from 'react';
import {View, Text, Image, StyleSheet} from 'react-native';
import SvgArt, {setTspan} from './SvgArt';
import rawArt from '../../assets/overlays/common/padelFullScreenLite';
import {withOverlayFonts} from './overlayFonts';

// Figma export carries CSS font stacks; resolve them to bundled faces once.
const art = withOverlayFonts(rawArt);
import {BROADCAST_BODY} from './overlayFonts';
import {AnimatedEntrance} from './anim';

/**
 * PadelFullScreen — the full-screen padel scoreboard (1920×1080), rendered
 * edge-to-edge over the camera.
 *
 * Performance-critical design: the ~190KB SVG art is made fully STATIC at
 * module load (every dynamic <tspan> blanked once), so react-native-svg parses
 * it exactly once for the life of the component. All live values — names, set
 * digits, points, serve ball, clock — are native <Text>/<View> overlays
 * absolutely positioned in art space. The previous approach regex-swapped
 * values into the XML per score change, forcing a full re-parse of the whole
 * 1920×1080 vector tree on the JS thread (twice: on-screen + the hidden
 * capture copy), which visibly froze the live screen on every point.
 *
 * The art also ships with NO embedded raster images (its Figma base64 PNGs
 * were stripped); sponsor/flag boxes are filled by the user's assets via
 * native <Image> overlays.
 *
 * Live values arrive as the normalised board props (via OverlayStackCanvas →
 * buildScoreboardProps): teamA/teamB names, sets [{a,b}], pointsA/pointsB,
 * servingTeam, clock.
 */

// Blank every dynamic tspan ONCE at module load so the XML string never
// changes at runtime (SvgArt memoises on xml identity → single parse).
// Markers are the unique x/y coords of each tspan in the 1920×1080 art.
const STATIC_MARKERS = [
  'y="402"', // team A name line 1
  'y="487"', // team A name line 2
  'y="675"', // team B name line 1
  'y="760"', // team B name line 2
  'x="954.112" y="473"', // A set 1
  'x="1135.8" y="473"', // A set 2
  'x="1337.3" y="473"', // A set 3
  'x="954.112" y="746"', // B set 1
  'x="1146.3" y="746"', // B set 2
  'x="1358.3" y="746"', // B set 3
  'x="1615.27" y="456"', // A points
  'x="1615.27" y="729"', // B points
  'x="823.309" y="133"', // match clock
];
const STATIC_ART = STATIC_MARKERS.reduce((s, m) => setTspan(m, '')(s), art);

// Split a team name into the board's two stacked lines.
function nameLines(name) {
  const s = String(name ?? '').trim();
  const i = s.indexOf('/');
  if (i === -1) return [s, ''];
  return [`${s.slice(0, i).trim()} /`, s.slice(i + 1).trim()];
}

// Approximate SVG text baseline from an RN Text top edge. The art font (Sora)
// isn't bundled — SvgXml already fell back to a system face — so we render the
// app font and convert baseline→top with a typical ~0.78em ascent.
const ASCENT = 0.78;

// Native text pinned in art space. x/y/size are 1920×1080 art units; y is the
// SVG baseline. Mirrors the art's negative letter-spacing (-.05em).
function ArtText({x, y, size, scale, color = '#fff', bold, children}) {
  const fs = size * scale;
  return (
    <Text
      numberOfLines={1}
      allowFontScaling={false}
      style={[
        styles.artText,
        bold && styles.artTextBold,
        {
          left: x * scale,
          top: (y - size * ASCENT) * scale,
          fontSize: fs,
          letterSpacing: -0.05 * fs,
          color,
        },
      ]}>
      {children}
    </Text>
  );
}

// Set-column x coords (Team A row / Team B row) in art space.
const SET_X_A = [954, 1136, 1337];
const SET_X_B = [954, 1146, 1358];

// Serve ball (circle) in art space, next to the serving team's points pill.
const BALL = {x: 1486, r: 26, yA: 421, yB: 694};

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
    const scale = width / 1920;
    const [a1, a2] = nameLines(teamA);
    const [b1, b2] = nameLines(teamB);
    const cell = (col, key) =>
      col && col[key] != null && col[key] !== '' ? String(col[key]) : '';
    const displayClock = clock != null ? String(clock) : '06:24';

    const effFlagA = flagAOverride || flagA;
    const effFlagB = flagBOverride || flagB;
    const effSponsorLeft = sponsorLeftOverride || (sponsors && sponsors[0]) || '';
    const effSponsorRight = sponsorRightOverride || (sponsors && sponsors[1]) || '';

    const ballStyle = useMemo(() => {
      if (servingTeam !== 'A' && servingTeam !== 'B') return null;
      const cy = servingTeam === 'A' ? BALL.yA : BALL.yB;
      const r = BALL.r * scale;
      return {
        position: 'absolute',
        left: BALL.x * scale - r,
        top: cy * scale - r,
        width: r * 2,
        height: r * 2,
        borderRadius: r,
        backgroundColor: '#ccff33',
        borderWidth: Math.max(1.5, 5 * scale),
        borderColor: '#fff',
      };
    }, [servingTeam, scale]);

    return (
      <AnimatedEntrance enabled={animated} from="bottom" distance={24} style={{width}}>
        <View ref={ref} collapsable={false} style={[styles.wrap, {width, height: width * 0.5625}]}>
          {/* Static art — parsed once, never touched again. */}
          <SvgArt xml={STATIC_ART} width={width} />

          {/* Team names (two stacked lines each). */}
          <ArtText x={373} y={402} size={75} scale={scale}>{a1}</ArtText>
          <ArtText x={373} y={487} size={75} scale={scale}>{a2}</ArtText>
          <ArtText x={385} y={675} size={75} scale={scale}>{b1}</ArtText>
          <ArtText x={385} y={760} size={75} scale={scale}>{b2}</ArtText>

          {/* Set columns. */}
          {SET_X_A.map((x, i) => (
            <ArtText key={`a${i}`} x={x} y={473} size={150} scale={scale} bold>
              {cell(sets[i], 'a')}
            </ArtText>
          ))}
          {SET_X_B.map((x, i) => (
            <ArtText key={`b${i}`} x={x} y={746} size={150} scale={scale} bold>
              {cell(sets[i], 'b')}
            </ArtText>
          ))}

          {/* Current-game points (dark text on the yellow pills). */}
          {showPoints ? (
            <>
              <ArtText x={1615} y={456} size={100} scale={scale} bold color="#002261">
                {String(pointsA ?? '')}
              </ArtText>
              <ArtText x={1615} y={729} size={100} scale={scale} bold color="#002261">
                {String(pointsB ?? '')}
              </ArtText>
            </>
          ) : null}

          {/* Serve ball. */}
          {ballStyle ? <View style={ballStyle} /> : null}

          <Slot uri={effFlagA} box={FLAG_A_BOX} scale={scale} />
          <Slot uri={effFlagB} box={FLAG_B_BOX} scale={scale} />
          <Slot uri={effSponsorLeft} box={SPONSOR_L_BOX} scale={scale} />
          <Slot uri={effSponsorRight} box={SPONSOR_R_BOX} scale={scale} />

          {/* Match clock (top center). */}
          <View
            style={[
              styles.clockBox,
              {
                left: (1920 / 2 - 250) * scale,
                top: 52 * scale,
                width: 500 * scale,
                height: 100 * scale,
              },
            ]}>
            <Text style={[styles.clockText, {fontSize: 78 * scale}]}>{displayClock}</Text>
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
      prevProps.showPoints === nextProps.showPoints &&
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
  artText: {
    position: 'absolute',
    fontFamily: BROADCAST_BODY,
    fontWeight: '400',
    includeFontPadding: false, // Android: top-align like an SVG baseline
  },
  // fontFamily REPEATED, not inherited. This is a modifier composed AFTER
  // `artText` in a style array, and the global StyleSheet patch fills a missing
  // family into anything that sets fontWeight (theme/fonts.js) — so without the
  // family named here, bolding a line of art text silently swapped it from the
  // broadcast face to the APP's, on the one surface that must never follow the
  // app's typography. Exactly the failure the patch's own comment warns about.
  artTextBold: {fontFamily: BROADCAST_BODY, fontWeight: '700'},
  placeholder: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phText: {color: 'rgba(255,255,255,0.4)', fontFamily: BROADCAST_BODY, fontWeight: '700', letterSpacing: 1},
  clockBox: {position: 'absolute', justifyContent: 'center', alignItems: 'center'},
  clockText: {color: '#ffffff', fontFamily: BROADCAST_BODY, fontWeight: '700', textAlign: 'center'},
});

export default PadelFullScreen;
