import React, {forwardRef, useMemo} from 'react';
import {View, StyleSheet} from 'react-native';
import SvgArt, {setTspan} from './SvgArt';
import art from '../../assets/overlays/common/padelFullScreen';
import {AnimatedEntrance} from './anim';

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

const PadelFullScreen = forwardRef(function PadelFullScreen(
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
  },
  ref,
) {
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
      // Match clock (left as the art default when no live value is supplied)
      ...(clock != null ? [setTspan('x="823.309" y="133"', String(clock))] : []),
    ];
    // Set 1/2/3 game columns — blank any set not yet played.
    for (let i = 0; i < 3; i++) {
      t.push(setTspan(`x="${SET_X_A[i]}" y="473"`, cell(sets[i], 'a')));
      t.push(setTspan(`x="${SET_X_B[i]}" y="746"`, cell(sets[i], 'b')));
    }
    t.push(injectServeBall(servingTeam));
    return t;
  }, [teamA, teamB, sets, pointsA, pointsB, showPoints, servingTeam, clock]);

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={24} style={{width}}>
      <View ref={ref} collapsable={false} style={styles.wrap}>
        <SvgArt xml={art} width={width} transforms={transforms} />
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  wrap: {backgroundColor: 'transparent'},
});

export default PadelFullScreen;
