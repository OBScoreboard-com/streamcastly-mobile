module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Reanimated 4 worklets. Must stay the LAST plugin.
  plugins: ['react-native-worklets/plugin'],
};
