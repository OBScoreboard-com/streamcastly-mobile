import {Platform, Text, TextInput} from 'react-native';

export const FONT_FAMILY = Platform.select({
  ios: 'Inter 18pt', // Matches the font family name inside the font files' metadata
  android: 'inter',   // Matches the name of the XML font-family resource in res/font/inter.xml
  default: 'sans-serif',
});

// Configure global font family fallback for iOS/Android in JS layer
export function configureGlobalFonts() {
  // Overriding defaultProps is a safe fallback for custom fonts.
  // Note: On Android, the native styles.xml provides the system-level default,
  // but on iOS, setting it here ensures all <Text> and <TextInput> components
  // default to Inter 18pt without manually updating every file's styles.
  try {
    if (!Text.defaultProps) {
      Text.defaultProps = {};
    }
    Text.defaultProps.style = {
      fontFamily: FONT_FAMILY,
      ...(Text.defaultProps.style || {}),
    };

    if (!TextInput.defaultProps) {
      TextInput.defaultProps = {};
    }
    TextInput.defaultProps.style = {
      fontFamily: FONT_FAMILY,
      ...(TextInput.defaultProps.style || {}),
    };
  } catch (e) {
    console.warn('Failed to inject global font family defaultProps:', e);
  }
}
