import React, {forwardRef, useMemo} from 'react';
import {View, StyleSheet} from 'react-native';
import SvgArt, {setLiteral} from '../overlays/SvgArt';
import {AnimatedEntrance, Pulse} from '../overlays/anim';
import rawSnowBlueArt from '../../assets/overlays/web/snow-blue-tier';
import rawAquaSlateArt from '../../assets/overlays/web/aqua-slate';
import rawRedClassicArt from '../../assets/overlays/web/red-classic';
import { withOverlayFonts } from '../overlays/overlayFonts';
import { deriveColorSlots, recolorTransform } from '../overlays/overlayColors';

// These arts bypass makeWebOverlay, so they resolve their own fonts here.
const snowBlueArt = withOverlayFonts(rawSnowBlueArt);
const aquaSlateArt = withOverlayFonts(rawAquaSlateArt);
const redClassicArt = withOverlayFonts(rawRedClassicArt);

/**
 * WebTierBoard — drives the THREE original web "tier" scoreboards (Snow Blue
 * Tier, Aqua Slate, Red Classic) with live data, keeping their exact Figma art.
 * Rather than redrawing, it swaps live values into the existing <text>/<image>
 * nodes of the original SVG (the SvgArt/setLiteral approach used by
 * WatchAlongLower), so the design is pixel-for-pixel the shipped one — just live.
 *
 * Per row: flag · name · serve mark · [left][points]. The left cell is current-
 * set GAMES for tennis-style (showPoints true) or GAMES WON for rally sports
 * (gamesA/gamesB stay 0, wins live in setsA/setsB). Flags accept a Media URL
 * (→ <image>) or an emoji (→ <text>); the serve mark moves to the serving row.
 * The original CSS font-size was lost on extraction, so we re-inject sizes.
 */
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const isUrl = v => typeof v === 'string' && /^(https?:|data:)/.test(v);

// Replace one original <text> node: inject font-size/weight + swap the tspan text.
function liveText(orig, value, fontSize) {
  const replaced = orig
    .replace('<text', `<text font-size="${fontSize}" font-weight="700"`)
    .replace(/(<tspan[^>]*>)[\s\S]*?(<\/tspan>)/, (_m, o, c) => `${o}${esc(value)}${c}`);
  return setLiteral(orig, replaced);
}

// Replace a flag <image> placeholder with the live flag: a URL → <image>, an
// emoji → <text>, nothing → removed. Box = {x,y,w,h} from the original art.
function liveFlag(orig, flag, box) {
  let markup = '';
  if (flag) {
    if (isUrl(flag)) {
      markup = `<image x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMid meet" xlink:href="${esc(flag)}"></image>`;
    } else {
      const fs = Math.round(box.h);
      const by = Math.round(box.y + box.h * 0.82);
      markup = `<text x="${box.x}" y="${by}" font-size="${fs}">${esc(flag)}</text>`;
    }
  }
  return setLiteral(orig, markup);
}

// ── per-theme config: exact original node strings + geometry ─────────────────
const BOARDS = {
  'blue-tier': {
    art: snowBlueArt,
    vb: {w: 629.09, h: 98.96},
    nameFS: 20,
    scoreFS: 22,
    nameA: '<text transform="translate(40 51.85)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">Player A</tspan></text>',
    nameB: '<text transform="translate(40 89.36)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">Player B</tspan></text>',
    leftA: '<text fill="#0062a2" text-anchor="middle" transform="translate(352,51.85)"><tspan x="0" y="0">0</tspan></text>',
    leftB: '<text fill="#0062a2" text-anchor="middle" transform="translate(352,89.36)"><tspan x="0" y="0">0</tspan></text>',
    pointsA: '<text fill="#0062a2" text-anchor="middle" transform="translate(400.1,51.85)"><tspan x="0" y="0">30</tspan></text>',
    pointsB: '<text fill="#0062a2" text-anchor="middle" transform="translate(400.1,89.36)"><tspan x="0" y="0">0</tspan></text>',
    flagA: {orig: '<image height="25" preserveAspectRatio="xMidYMid meet" width="25" x="10" xlink:href="/placeholder-crests/brazil.png" y="29.5"></image>', x: 10, y: 29.5, w: 25, h: 25},
    flagB: {orig: '<image height="25" preserveAspectRatio="xMidYMid meet" width="25" x="10" xlink:href="/placeholder-crests/spain.png" y="66.49"></image>', x: 10, y: 66.49, w: 25, h: 25},
    serve: {
      orig: '<circle cx="314.78" cy="42.17" r="3.27" fill="rgb(255, 255, 255)"></circle>',
      b: '<circle cx="314.78" cy="79.68" r="3.27" fill="rgb(255, 255, 255)"></circle>',
      a: {x: 314.78, y: 42.17}, bc: {x: 314.78, y: 79.68}, r: 7,
    },
  },
  'aqua-slate': {
    art: aquaSlateArt,
    vb: {w: 458.99, h: 92.48},
    nameFS: 19,
    scoreFS: 21,
    nameA: '<text transform="matrix(0.96 0 0 1 5.6 48.91)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">Player A</tspan></text>',
    nameB: '<text transform="matrix(0.96 0 0 1 5.87 82)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">Player B</tspan></text>',
    leftA: '<text text-anchor="middle" transform="matrix(0.96 0 0 1 293 48.29)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">0</tspan></text>',
    leftB: '<text text-anchor="middle" transform="matrix(0.96 0 0 1 293 82)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">0</tspan></text>',
    pointsA: '<text text-anchor="middle" transform="matrix(0.96 0 0 1 330 48.29)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">30</tspan></text>',
    pointsB: '<text text-anchor="middle" transform="matrix(0.96 0 0 1 330 82)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">0</tspan></text>',
    flagA: {orig: '<image height="28" width="45" x="210" xlink:href="/placeholder-crests/brazil.png" y="25"></image>', x: 210, y: 25, w: 45, h: 28},
    flagB: {orig: '<image height="28" width="45" x="210" xlink:href="/placeholder-crests/spain.png" y="59"></image>', x: 210, y: 59, w: 45, h: 28},
    serve: {
      orig: '<ellipse cx="262.04" cy="39.98" data-name="circle-p2" id="pickleball-green-svg-circle-p2-2" rx="3.17" ry="3.47" fill="rgb(231, 236, 158)"></ellipse>',
      b: '<ellipse cx="262.04" cy="73.07" data-name="circle-p2" id="pickleball-green-svg-circle-p2-2" rx="3.17" ry="3.47" fill="rgb(231, 236, 158)"></ellipse>',
      a: {x: 262.04, y: 39.98}, bc: {x: 262.04, y: 73.07}, r: 7,
    },
  },
  'red-classic': {
    art: redClassicArt,
    vb: {w: 501.85, h: 91.44},
    nameFS: 20,
    scoreFS: 22,
    nameA: '<text transform="translate(54 46.41)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">Player A</tspan></text>',
    nameB: '<text transform="translate(54 81)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">Player B</tspan></text>',
    // Red board: points cell (x366, on red) is the highlighted one; games at x407.
    pointsA: '<text text-anchor="middle" transform="translate(366 47.31)" fill="rgb(35, 31, 32)"><tspan x="0" y="0">30</tspan></text>',
    pointsB: '<text text-anchor="middle" transform="translate(366 81.18)" fill="rgb(35, 31, 32)"><tspan x="0" y="0">0</tspan></text>',
    leftA: '<text text-anchor="middle" transform="translate(407.14 47.31)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">0</tspan></text>',
    leftB: '<text text-anchor="middle" transform="translate(407.14 81.76)" fill="rgb(255, 255, 255)"><tspan x="0" y="0">0</tspan></text>',
    flagA: {orig: '<image height="28" width="45" x="3" xlink:href="/placeholder-crests/brazil.png" y="27"></image>', x: 3, y: 27, w: 45, h: 28},
    flagB: {orig: '<image height="28" width="45" x="3" xlink:href="/placeholder-crests/spain.png" y="61"></image>', x: 3, y: 61, w: 45, h: 28},
    serve: {
      orig: '<path d="m332.62 47.31-7.4-7.4 7.4-7.41v14.81z" id="pickleball-red-svg-tri1" fill="rgb(220, 30, 49)"></path>',
      b: '<path d="m332.62 81.9-7.4-7.4 7.4-7.41v14.81z" id="pickleball-red-svg-tri1" fill="rgb(220, 30, 49)"></path>',
      a: {x: 327, y: 40}, bc: {x: 327, y: 74.6}, r: 8,
    },
  },
};

/**
 * Colour slots per theme, derived from the art the way the other web-exported
 * overlays are (this board renders the SAME exported SVG, so its palette has to
 * be editable the same way).
 */
const SLOTS = Object.fromEntries(
  Object.entries(BOARDS).map(([name, cfg]) => [name, deriveColorSlots(cfg.art)]),
);

export function colorSlotsFor(theme) {
  const s = SLOTS[theme] || SLOTS['blue-tier'];
  return {
    defaultColor: s.defaultColor,
    colorLabels: s.colorLabels,
    colorGroups: s.colorGroups,
    colorLiterals: s.literals,
  };
}

const WebTierBoard = forwardRef(function WebTierBoard(
  {
    theme = 'blue-tier',
    colors = null,
    teamA = 'Player A',
    teamB = 'Player B',
    pointsA = '0',
    pointsB = '0',
    gamesA = 0,
    gamesB = 0,
    setsA = 0,
    setsB = 0,
    servingTeam = null,
    flagA = null,
    flagB = null,
    showPoints = true,
    width = 460,
    animated = true,
  },
  ref,
) {
  const cfg = BOARDS[theme] || BOARDS['blue-tier'];
  const height = Math.round((width * cfg.vb.h) / cfg.vb.w);
  const s = width / cfg.vb.w;

  // Left cell = current-set games (tennis-style) or games won (rally).
  const leftA = showPoints ? gamesA : setsA;
  const leftB = showPoints ? gamesB : setsB;

  const transforms = useMemo(() => {
    const ts = [
      liveText(cfg.nameA, teamA, cfg.nameFS),
      liveText(cfg.nameB, teamB, cfg.nameFS),
      liveText(cfg.leftA, leftA ?? 0, cfg.scoreFS),
      liveText(cfg.leftB, leftB ?? 0, cfg.scoreFS),
      liveText(cfg.pointsA, pointsA == null ? '' : pointsA, cfg.scoreFS),
      liveText(cfg.pointsB, pointsB == null ? '' : pointsB, cfg.scoreFS),
      liveFlag(cfg.flagA.orig, flagA, cfg.flagA),
      liveFlag(cfg.flagB.orig, flagB, cfg.flagB),
    ];
    // Serve mark: original art has it on row A; move to B or remove as needed.
    if (servingTeam === 'B') ts.push(setLiteral(cfg.serve.orig, cfg.serve.b));
    else if (servingTeam !== 'A') ts.push(setLiteral(cfg.serve.orig, ''));
    const recolor = recolorTransform(
      {defaultColor: SLOTS[theme]?.defaultColor, colorLiterals: SLOTS[theme]?.literals},
      colors,
    );
    if (recolor) ts.push(recolor);
    return ts;
  }, [cfg, theme, colors, teamA, teamB, leftA, leftB, pointsA, pointsB, flagA, flagB, servingTeam]);

  const sc = servingTeam === 'B' ? cfg.serve.bc : cfg.serve.a;
  const pulseColor = theme === 'red-classic' ? '#dc1e31' : '#ffffff';

  return (
    <AnimatedEntrance enabled={animated} from="bottom" distance={26} style={{width, height}}>
      <View ref={ref} style={{width, height}} collapsable={false}>
        <SvgArt xml={cfg.art} width={width} transforms={transforms} />
        {animated && servingTeam ? (
          <Pulse
            enabled
            style={[
              styles.servePulse,
              {
                left: (sc.x - cfg.serve.r) * s,
                top: (sc.y - cfg.serve.r) * s,
                width: cfg.serve.r * 2 * s,
                height: cfg.serve.r * 2 * s,
                borderRadius: cfg.serve.r * s,
                borderColor: pulseColor,
              },
            ]}
          />
        ) : null}
      </View>
    </AnimatedEntrance>
  );
});

const styles = StyleSheet.create({
  servePulse: {position: 'absolute', borderWidth: 1.5},
});

export default WebTierBoard;
