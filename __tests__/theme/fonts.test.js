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
