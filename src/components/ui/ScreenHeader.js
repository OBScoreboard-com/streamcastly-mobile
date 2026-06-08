import React from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';

// Standard screen header: optional back button on the left, title, optional
// right slot. Used by Settings, Match History, Template Editor, Templates.
//
// Two layouts:
//  - align="center" (default): back arrow ╎ centred title ╎ right slot.
//    Best for pushed screens that have a back button.
//  - align="left": big left-aligned title with the right slot pinned to the
//    far edge. Best for root/tab screens with no back button and several
//    action buttons (e.g. Templates' ⏱ + ⚙ row), where centring the title
//    between an empty left and a crowded right reads as off-balance.
//
// For screens that need multiple right-side buttons pass them as a fragment
// into the `right` prop; the slot lays them out in a row with a gap.
export default function ScreenHeader({title, subtitle, onBack, right, align = 'center'}) {
  const {palette: t} = useTheme();

  if (align === 'left') {
    return (
      <View style={styles.rowLeft}>
        <View style={styles.leftBlock}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
              style={styles.backRow}>
              <Text style={[styles.back, {color: t.textMuted}]}>← Back</Text>
            </TouchableOpacity>
          ) : null}
          <Text style={[styles.titleLeft, {color: t.text}]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitleLeft, {color: t.textSubtle}]}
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
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
          style={styles.side}>
          <Text style={[styles.back, {color: t.textMuted}]}>← Back</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.side} />
      )}

      <View style={styles.center}>
        <Text style={[styles.title, {color: t.text}]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, {color: t.textSubtle}]} numberOfLines={1}>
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
  side: {minWidth: 80},
  rightSide: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8},
  center: {flex: 1, alignItems: 'center'},
  back: {fontSize: 14, fontWeight: '600'},
  title: {fontSize: 18, fontWeight: '700', textAlign: 'center'},
  subtitle: {fontSize: 12, marginTop: 2},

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
  backRow: {marginBottom: 4},
  titleLeft: {fontSize: 26, fontWeight: '800', letterSpacing: -0.5},
  subtitleLeft: {fontSize: 13, marginTop: 3},
  rightSlot: {flexDirection: 'row', alignItems: 'center', gap: 8},
});
