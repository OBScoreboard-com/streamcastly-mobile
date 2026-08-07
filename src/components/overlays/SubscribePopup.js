import React, {forwardRef, useMemo} from 'react';
import {View, StyleSheet} from 'react-native';
import SvgArt, {setLiteral} from './SvgArt';
import rawTextured from '../../assets/overlays/common/subscribeBtn';
import rawPill from '../../assets/overlays/common/subscribeBtn2';
import rawFlat from '../../assets/overlays/common/subscribeBtn3';
import {withOverlayFonts} from './overlayFonts';

// Figma exports carry CSS font stacks; resolve them to bundled faces once.
const textured = withOverlayFonts(rawTextured);
const pill = withOverlayFonts(rawPill);
const flat = withOverlayFonts(rawFlat);
import {AnimatedEntrance, Pulse} from './anim';

// Three exported Figma subscribe styles the user can choose between.
const STYLES = {textured, pill, flat};
export const SUBSCRIBE_STYLES = ['textured', 'pill', 'flat'];

/**
 * SubscribePopup — the exact Figma subscribe button art. `style` picks one of
 * the three exported designs (textured / pill / flat); the channel handle is
 * swapped into the SVG's text. Triggered live: slides in from the left with a
 * gentle pulse, then auto-hides.
 */
const SubscribePopup = forwardRef(function SubscribePopup(
  {handle = 'OBSCOREBOARD.COM', theme = 'textured', width = 320, animated = true},
  ref,
) {
  const xml = STYLES[theme] || STYLES.textured;
  const transforms = useMemo(() => [setLiteral('OBSCOREBOARD.COM', handle)], [handle]);
  return (
    <AnimatedEntrance enabled={animated} from="left" distance={26} style={{width}}>
      <Pulse enabled={animated} min={0.85} scaleTo={1.04} duration={900}>
        <View ref={ref} collapsable={false} style={styles.wrap}>
          <SvgArt xml={xml} width={width} transforms={transforms} />
        </View>
      </Pulse>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  wrap: {backgroundColor: 'transparent'},
});

export default SubscribePopup;
