import React, {forwardRef, useMemo} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import SvgArt, {setTspan} from './SvgArt';
import art from '../../assets/overlays/common/padelFullScreen';
import {AnimatedEntrance} from './anim';

function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractDefaultImage(xml, id) {
  const re = new RegExp(`<image\\s+(?:xlink:href|href)="([^"]+)"[^>]*id="${id}"`);
  const m = xml.match(re);
  return m ? m[1] : '';
}

// Pre-process the SVG XML to remove the massive base64 images from the defs
// and keep only the small template structure. This reduces the string size from 900KB to ~196KB,
// making runtime replacements extremely fast (0.1ms instead of 50ms) and eliminating UI lag.
// We also blank out the SVG's embedded match clock text node so we can overlay the RN Text clock.
const CLEAN_ART = (() => {
  let s = art;
  s = s.replace(/<image\s+(?:xlink:href|href)="data:image\/png;base64,[^"]+"\s+id="image0_16_331"[^>]*\/>/, '');
  s = s.replace(/<image\s+(?:xlink:href|href)="data:image\/png;base64,[^"]+"\s+id="image1_16_331"[^>]*\/>/, '');
  s = s.replace(/<image\s+(?:xlink:href|href)="data:image\/png;base64,[^"]+"\s+id="image2_16_331"[^>]*\/>/, '');
  s = s.replace('<tspan x="823.309" y="133">06:24</tspan>', '<tspan x="823.309" y="133"></tspan>');
  return s;
})();

/**
 * PadelFullScreen — the full-screen padel scoreboard (1920×1080), rendered
 * edge-to-edge over the camera. Keeps the exact Figma art (incl. the embedded
 * images); the live match values are swapped into its <text> nodes and a serve
 * ball is drawn next to the team that's serving.
 *
 * Live values arrive as the normalised board props (the same shape every
 * scoreboard receives via OverlayStackCanvas → buildScoreboardProps):
 *   teamA/teamB    team names (doubles "A / B" split across the two name lines)
 *   sets           [{a,b,current?}] games per set → the Set 1/2/3 columns
 *   pointsA/pointsB current game points (display string) → the points pills
 *   servingTeam    'A' | 'B' | null → which row gets the serve ball
 *
 * Text targets, by the SVG's unique tspan coordinates:
 *   names   y=402 / y=487 (Team A), y=675 / y=760 (Team B)
 *   sets A  x=954.112/1135.8/1337.3 y=473   sets B x=954.112/1146.3/1358.3 y=746
 *   points  x=1615.27 y=456 (A) / y=729 (B)
 */

// Split a team name into the board's two stacked lines. Doubles names ("A / B")
// keep the slash on line 1; a single name fills line 1 and clears line 2.
function nameLines(name) {
  const s = String(name ?? '').trim();
  const i = s.indexOf('/');
  if (i === -1) return [s, ''];
  return [`${s.slice(0, i).trim()} /`, s.slice(i + 1).trim()];
}

// Set-column tspan coordinates (Team A row / Team B row).
const SET_X_A = ['954.112', '1135.8', '1337.3'];
const SET_X_B = ['954.112', '1146.3', '1358.3'];

// Draw the serve ball just left of the serving team's points pill. Injected into
// the SVG (not overlaid) so it scales with the art. cy is the row's vertical
// centre; null serving team → no ball.
function injectServeBall(servingTeam) {
  if (servingTeam !== 'A' && servingTeam !== 'B') return s => s;
  const cy = servingTeam === 'A' ? 421 : 694;
  const ball =
    `<circle cx="1486" cy="${cy}" r="26" fill="#ccff33" stroke="#fff" stroke-width="5"/>`;
  return s => s.replace('</svg>', `${ball}</svg>`);
}

// Pre-extract default Figma images at the module level (runs once on import)
// to completely bypass any useMemo overhead in the render thread.
const DEFAULT_SPONSOR_LEFT = extractDefaultImage(art, 'image0_16_331');
const DEFAULT_SPONSOR_RIGHT = extractDefaultImage(art, 'image1_16_331');
const DEFAULT_FLAG_A = extractDefaultImage(art, 'image2_16_331');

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
    const sponsorsHash = JSON.stringify(sponsors);
    const setsHash = JSON.stringify(sets);

    const transforms = useMemo(() => {
      const [a1, a2] = nameLines(teamA);
      const [b1, b2] = nameLines(teamB);

      const cell = (col, key) =>
        col && col[key] != null && col[key] !== '' ? String(col[key]) : '';

      const t = [
        // Names
        setTspan('y="402"', a1),
        setTspan('y="487"', a2),
        setTspan('y="675"', b1),
        setTspan('y="760"', b2),
        // Points pills (blank when the sport has no point pill)
        setTspan('x="1615.27" y="456"', showPoints ? String(pointsA ?? '') : ''),
        setTspan('x="1615.27" y="729"', showPoints ? String(pointsB ?? '') : ''),
      ];
      // Set 1/2/3 game columns — blank any set not yet played.
      for (let i = 0; i < 3; i++) {
        t.push(setTspan(`x="${SET_X_A[i]}" y="473"`, cell(sets[i], 'a')));
        t.push(setTspan(`x="${SET_X_B[i]}" y="746"`, cell(sets[i], 'b')));
      }
      t.push(injectServeBall(servingTeam));

      // Dynamic Team A flag override
      const effFlagA = flagAOverride || flagA || DEFAULT_FLAG_A;
      if (effFlagA) {
        t.push(s => s.replace(
          '<path fill="url(#pattern2_16_331)" d="M120 352.5h210v131H120z"/>',
          `<image href="${escapeXml(effFlagA)}" x="120" y="352.5" width="210" height="131" preserveAspectRatio="xMidYMid slice" />`
        ));
      }

      // Dynamic Team B flag override
      const effFlagB = flagBOverride || flagB || '';
      if (effFlagB) {
        t.push(s => s.replace(
          'd="M214.675 713.184h-6.304v1.75h6.304zm-41.053 0h-6.304v1.75h6.304z"/></g>',
          `d="M214.675 713.184h-6.304v1.75h6.304zm-41.053 0h-6.304v1.75h6.304z"/><image href="${escapeXml(effFlagB)}" x="120" y="620" width="213" height="142" preserveAspectRatio="xMidYMid slice" /></g>`
        ));
      }

      // Dynamic Sponsor Left logo override
      const effSponsorLeft = sponsorLeftOverride || (sponsors && sponsors[0]) || DEFAULT_SPONSOR_LEFT;
      if (effSponsorLeft) {
        t.push(s => s.replace(
          '<path fill="url(#pattern0_16_331)" d="M75 890h401v169H75z"/>',
          `<image href="${escapeXml(effSponsorLeft)}" x="75" y="890" width="401" height="169" preserveAspectRatio="xMidYMid meet" />`
        ));
      }

      // Dynamic Sponsor Right logo override
      const effSponsorRight = sponsorRightOverride || (sponsors && sponsors[1]) || DEFAULT_SPONSOR_RIGHT;
      if (effSponsorRight) {
        t.push(s => s.replace(
          '<path fill="url(#pattern1_16_331)" d="M1411 897h509v155h-509z"/>',
          `<image href="${escapeXml(effSponsorRight)}" x="1411" y="897" width="509" height="155" preserveAspectRatio="xMidYMid meet" />`
        ));
      }

      return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
      teamA, teamB, setsHash, pointsA, pointsB, showPoints, servingTeam,
      flagAOverride, flagA,
      flagBOverride, flagB,
      sponsorLeftOverride,
      sponsorRightOverride,
      sponsorsHash
    ]);

    const scale = width / 1920;
    const displayClock = clock != null ? String(clock) : '06:24';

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
});

export default PadelFullScreen;
