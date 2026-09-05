import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TAB_BAR_SPACE} from './tabBarLayout';

/**
 * How much room a tab screen's SCROLLING CONTENT should leave at its end so the
 * last row clears the docked tab bar.
 *
 * This belongs on the scroll view's `contentContainerStyle`, not on the screen
 * container. Padding the container instead shortens the scroll viewport, which
 * leaves a dead band of flat background between the content and the screen
 * edge — the bar then reads as sitting on its own separate panel rather than
 * sitting over the app. Padding the content lets the list run under the blur,
 * which is the whole point of making it translucent.
 */
export default function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return TAB_BAR_SPACE + insets.bottom;
}
