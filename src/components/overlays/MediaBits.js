import React from 'react';
import {Text, Image, StyleSheet} from 'react-native';
import {BROADCAST_BODY} from './overlayFonts';
import {SampleCrest, SamplePlayer, SampleSponsor, SampleTournament, sampleFlag} from '../../assets/sample';

/**
 * Media "bits" — the building blocks Phase-2 live overlays use for image slots.
 * Each renders the user's custom media (a Media Library URL) when present, and
 * otherwise falls back to a bundled sample (assets/sample), so a slot is never
 * empty. Clearing the field (URL → '') reverts to the sample automatically.
 */

// Team / federation crest. Custom logo or a monogram SampleCrest.
export function CrestBit({uri, seed, size = 64, style}) {
  if (uri) return <Image source={{uri}} style={[{width: size, height: size}, style]} resizeMode="contain" />;
  return <SampleCrest size={size} seed={seed} style={style} />;
}

// National flag. Custom flag image, else the side's sample emoji in a chip.
export function FlagBit({uri, side = 'A', flag, size = 34, style}) {
  if (uri) {
    return (
      <Image
        source={{uri}}
        style={[bitStyles.flagImg, {width: Math.round(size * 1.34), height: size}, style]}
        resizeMode="cover"
      />
    );
  }
  return <Text style={[{fontSize: size}, style]}>{flag || sampleFlag(side)}</Text>;
}

// Player headshot. Custom photo or a SamplePlayer silhouette.
export function PhotoBit({uri, width = 160, height = 200, radius = 10, style}) {
  if (uri) {
    return <Image source={{uri}} style={[{width, height, borderRadius: radius}, style]} resizeMode="cover" />;
  }
  return <SamplePlayer width={width} height={height} style={style} />;
}

// Sponsor logo. Custom logo or a SampleSponsor wordmark pill.
export function SponsorBit({uri, label, width = 132, height = 44, style}) {
  if (uri) return <Image source={{uri}} style={[{width, height}, style]} resizeMode="contain" />;
  return <SampleSponsor width={width} height={height} label={label} style={style} />;
}

// Tournament / federation logo. Custom logo or a SampleTournament emblem.
export function TournamentBit({uri, label, size = 72, style}) {
  if (uri) return <Image source={{uri}} style={[{width: size, height: size}, style]} resizeMode="contain" />;
  return <SampleTournament size={size} label={label} style={style} />;
}

export const bitText = StyleSheet.create({
  f: {fontFamily: BROADCAST_BODY},
});

const bitStyles = StyleSheet.create({
  flagImg: {borderRadius: 3},
});
