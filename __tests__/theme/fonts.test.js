import fs from 'fs';
import path from 'path';
import {StyleSheet} from 'react-native';
import {FONT_DISPLAY, FONT_FAMILY} from '../../src/theme/fonts';

// The previous approach (Text.defaultProps.style) was a silent no-op under
// React 19 — it failed without an error and the app quietly rendered the
// system face. These assert the replacement actually applies, so a future
// regression is a red test rather than a UI that just looks slightly off.
describe('global font family', () => {
  it('gives text styles the body face', () => {
    const styles = StyleSheet.create({label: {fontSize: 15, color: 'red'}});
    expect(styles.label.fontFamily).toBe(FONT_FAMILY);
  });

  it('detects text styles by any font-defining property, not just fontSize', () => {
    const styles = StyleSheet.create({
      weighted: {fontWeight: '600'},
      italic: {fontStyle: 'italic'},
    });
    for (const key of Object.keys(styles)) {
      expect(styles[key].fontFamily).toBe(FONT_FAMILY);
    }
  });

  // Modifier styles are composed LAST in a style array, so giving them a
  // family lets them silently override the display face of whatever they
  // modify. This shipped once: the two centred onboarding intro headlines
  // took `styles.centerText` as an override and rendered in Inter while every
  // other step used the condensed face.
  it('leaves text MODIFIERS without a family so they cannot override a face', () => {
    const styles = StyleSheet.create({
      centerText: {textAlign: 'center', maxWidth: '100%'},
      strike: {textDecorationLine: 'line-through'},
      tracked: {letterSpacing: 0.5},
      leaded: {lineHeight: 20},
      cased: {textTransform: 'uppercase'},
    });
    for (const key of Object.keys(styles)) {
      expect(styles[key].fontFamily).toBeUndefined();
    }
  });

  it('keeps the display face when a modifier is composed over it', () => {
    const styles = StyleSheet.create({
      headline: {fontFamily: FONT_DISPLAY, fontSize: 33},
      centerText: {textAlign: 'center'},
    });
    const flat = StyleSheet.flatten([styles.headline, {color: 'red'}, styles.centerText]);
    expect(flat.fontFamily).toBe(FONT_DISPLAY);
    expect(flat.textAlign).toBe('center');
  });

  it('never overrides an explicit family, so the display face survives', () => {
    const styles = StyleSheet.create({
      title: {fontFamily: FONT_DISPLAY, fontSize: 26},
      icon: {fontFamily: 'SomeIconFont', fontSize: 18},
    });
    expect(styles.title.fontFamily).toBe(FONT_DISPLAY);
    expect(styles.icon.fontFamily).toBe('SomeIconFont');
  });

  it('leaves layout styles alone', () => {
    const styles = StyleSheet.create({row: {flexDirection: 'row', padding: 8}});
    expect(styles.row.fontFamily).toBeUndefined();
  });

  it('is idempotent if the module is evaluated twice', () => {
    jest.isolateModules(() => require('../../src/theme/fonts'));
    const styles = StyleSheet.create({label: {fontSize: 12}});
    expect(styles.label.fontFamily).toBe(FONT_FAMILY);
  });
});

/**
 * The declared family is only real if the FILES backing it ship. A missing cut
 * does not error — the text just renders in the system face, which is precisely
 * the failure mode this whole module exists to prevent (see the React 19
 * defaultProps note above), and the one that already cost this repo a release
 * when a font's filename did not match its PostScript name.
 *
 * These read the REAL directories, the same way overlayFonts.test.js does.
 */
describe('the body face actually ships', () => {
  const ROOT = path.join(__dirname, '../..');
  // The weights the type scale asks for (400 body → 900 for the odd numeral),
  // and the six the Android family resource binds.
  const CUTS = ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold', 'Black'];

  it('has every League Spartan cut in assets/fonts', () => {
    for (const cut of CUTS) {
      const file = path.join(ROOT, 'assets/fonts', `LeagueSpartan-${cut}.ttf`);
      expect(fs.existsSync(file)).toBe(true);
    }
  });

  it('registers each of them with iOS', () => {
    // iOS resolves a face by PostScript name and only loads what UIAppFonts
    // lists; a file present in the bundle but absent here is invisible.
    const plist = fs.readFileSync(path.join(ROOT, 'ios/PadelScoreboard/Info.plist'), 'utf8');
    for (const cut of CUTS) {
      expect(plist).toContain(`<string>LeagueSpartan-${cut}.ttf</string>`);
    }
  });

  it('binds each weight to a real file in the Android family resource', () => {
    // Android has no cascade: the res/font family is what maps a fontWeight to
    // a FILE, and a dangling @font reference fails the resource build.
    const dir = path.join(ROOT, 'android/app/src/main/res/font');
    const xml = fs.readFileSync(path.join(dir, 'league_spartan.xml'), 'utf8');
    const refs = [...xml.matchAll(/@font\/(\w+)/g)].map(m => m[1]);
    expect(refs).toHaveLength(CUTS.length);
    for (const ref of refs) {
      expect(fs.existsSync(path.join(dir, `${ref}.ttf`))).toBe(true);
    }
  });

  it('keeps the BROADCAST faces off the app theme', () => {
    // Nineteen hand-built overlays and scoreboards used to import the app's
    // FONT_FAMILY / FONT_DISPLAY, so changing the app's typography restyled
    // graphics that go ON AIR. They pin their own faces now; this fails if any
    // of them starts reading a UI token again.
    const dirs = ['src/components/overlays', 'src/components/scoreboards'];
    const offenders = [];
    for (const dir of dirs) {
      const abs = path.join(ROOT, dir);
      for (const file of fs.readdirSync(abs)) {
        if (!file.endsWith('.js')) continue;
        const src = fs.readFileSync(path.join(abs, file), 'utf8');
        if (/from '.*theme\/fonts'/.test(src)) offenders.push(`${dir}/${file}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('names the family the way each platform resolves it', () => {
    // iOS wants the family name out of the font metadata ("League Spartan");
    // Android wants the res/font resource name ("league_spartan"). Getting
    // these crossed renders the system face on one platform only.
    expect(['League Spartan', 'league_spartan', 'sans-serif']).toContain(FONT_FAMILY);
    // Both faces are League Spartan now — see the note in theme/fonts.js about
    // what that costs and what pays for it.
    expect(FONT_DISPLAY).toBe(FONT_FAMILY);
  });
});
