module.exports = {
  root: true,
  extends: '@react-native',
  // Bundled Ruby gems (from `bundle install` for CocoaPods) ship their own JS;
  // it's not our source and must not be linted.
  ignorePatterns: ['vendor/', 'ios/Pods/', 'node_modules/'],
};
