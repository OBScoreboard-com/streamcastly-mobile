import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import {type} from '../../theme/typography';
import {BackIcon} from './icons';
import IconButton from './IconButton';

// Standard screen header: optional back button on the left, title, optional
// right slot. Used by Settings, Match History, Template Editor, Templates.
//
// The back control is a circular icon button (just the arrow, no label) so it
// matches the round action buttons in the right slot.
//
// Two layouts:
//  - align="center" (default): back circle ╎ centred title ╎ right slot.
//    Best for pushed screens that have a back button.
//  - align="left": big left-aligned title with the right slot pinned to the
//    far edge. Best for root/tab screens with no back button.
//
// For screens that need multiple right-side buttons pass them as a fragment
// into the `right` prop; the slot lays them out in a row with a gap.
export default function ScreenHeader({title, subtitle, onBack, right, align = 'center'}) {
  const {palette: t} = useTheme();

  const backButton = (
    <IconButton
      icon={<BackIcon size={20} color={t.text} />}
      onPress={onBack}
      accessibilityLabel="Back"
      size={38}
    />
  );

  if (align === 'left') {
    return (
      <View style={styles.rowLeft}>
        <View style={styles.leftBlock}>
          {onBack ? <View style={styles.backCircle}>{backButton}</View> : null}
          <Text style={[styles.titleLeft, {color: t.text}]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitleLeft, {color: t.textSubtle, fontFamily: t.fontFamily}]}
              numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View style={styles.rightSlot}>{right}</View> : null}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <View style={styles.side}>{onBack ? backButton : null}</View>

      <View style={styles.center}>
        <Text style={[styles.title, {color: t.text}]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, {color: t.textSubtle, fontFamily: t.fontFamily}]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={[styles.side, styles.rightSide]}>{right ?? null}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  side: {minWidth: 72, justifyContent: 'center'},
  rightSide: {flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8},
  center: {flex: 1, alignItems: 'center'},
  title: {...type.subheading, fontSize: 19, textAlign: 'center'},
  subtitle: {...type.caption, marginTop: 1},

  // align="left" — big root-screen title with actions pinned right.
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 12,
  },
  leftBlock: {flex: 1},
  backCircle: {alignSelf: 'flex-start', marginBottom: 12},
  titleLeft: type.title,
  subtitleLeft: {...type.sub, marginTop: 2},
  rightSlot: {flexDirection: 'row', alignItems: 'center', gap: 8},
});
