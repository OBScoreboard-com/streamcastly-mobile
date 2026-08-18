import React, {useMemo} from 'react';
import {View, Text, TouchableOpacity, useWindowDimensions} from 'react-native';
import {ChevronRightIcon, ImageIcon, TeamsIcon} from '../../../components/ui/icons';
import {activityByWeek, periodDelta, streamingTotals} from '../../history/analytics';
import styles from './DashboardSection.styles';

// The card is sized as a FRACTION OF THE SCREEN, not a fixed height: it is
// meant to be about a third of what you see, and a number that is a third of a
// Pro Max is half of an SE. Clamped at both ends so a small phone still gets a
// readable chart and a tablet does not hand a third of a page to six bars.
const SHARE_OF_SCREEN = 0.3;
const MIN_HEIGHT = 210;
const MAX_HEIGHT = 300;

// Six weeks of bars: enough to read a rhythm, few enough that each bar is still
// wide enough to hit and to tell apart.
const WEEKS = 6;

/**
 * The analytics card above the saved streams.
 *
 * WHAT IT IS FOR, AND WHY IT IS THIS SIZE. Two earlier versions bracketed this
 * one: the whole dashboard (which pushed the first stream card below the fold)
 * and a single summary line (which was honest but said nothing you could look
 * at). This is the middle — about a third of the screen, carrying the two
 * figures worth quoting and a chart that answers a question a number cannot:
 * are we streaming more or less than we were?
 *
 * THE CHART IS THE POINT. Six weekly bars, because this app is used on match
 * nights: seven daily bars would be five empty ones and a spike, which reads as
 * "nothing happening" rather than as a weekly rhythm. Under it, a single
 * stacked bar splits those streams by destination — one row of pixels that
 * replaces a whole section of the old design.
 *
 * Everything is aggregated by the pure functions in history/analytics.js. This
 * component lays them out and does no arithmetic beyond scaling bars to fit.
 *
 * Props:
 *   matches   rows from history/data#listMatches
 *   loading   history has not arrived — figures hold their shape with a dash
 *             rather than flashing a zero that is not true yet
 *   t         theme palette
 *   onOpenAnalytics / onOpenTeams / onOpenMedia
 */
export default function DashboardSection({
  matches = [],
  loading = false,
  t,
  onOpenAnalytics,
  onOpenTeams,
  onOpenMedia,
}) {
  const {height: screenH} = useWindowDimensions();
  const cardH = Math.round(
    Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, screenH * SHARE_OF_SCREEN)),
  );

  const {totals, weeks, delta} = useMemo(
    () => ({
      totals: streamingTotals(matches),
      weeks: activityByWeek(matches, {weeks: WEEKS}),
      // "+3 vs prior" — the design's delta line, over the same window the bars
      // cover so the two agree about what "recently" means.
      delta: periodDelta(matches, {days: WEEKS * 7}),
    }),
    [matches],
  );

  // Bars are scaled against the BUSIEST week, not against a fixed ceiling: the
  // question is which weeks were busier than which, and a fixed ceiling turns a
  // quiet season into six identical stubs.
  const peak = weeks.reduce((n, w) => Math.max(n, w.count), 0);
  const hasHistory = totals.matches > 0;

  return (
    <View style={styles.root}>
      <TouchableOpacity
        onPress={onOpenAnalytics}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={
          loading
            ? 'Analytics'
            : `Analytics. ${totals.streamed} streams, ${totals.totalLabel} on air`
        }
        style={[
          styles.card,
          {height: cardH, backgroundColor: t.surfaceMuted, borderColor: t.hairline},
        ]}>
        {/* Kicker row: what this is, and the window it covers. */}
        <View style={styles.head}>
          <Text style={[styles.headTitle, {color: t.textMuted}]}>Analytics</Text>
          <Text style={[styles.headRange, {color: t.textFaint}]}>{WEEKS} weeks</Text>
        </View>

        {/* THE NUMBER IS THE CARD, which is the design's whole idea for this
            widget: one figure large enough to read across a room, its meaning
            underneath in a micro-kicker, and the shape it came from below that.
            Tabular so the digits do not jitter when history reloads. */}
        <Text style={[styles.hero, {color: t.text}]}>
          {loading ? '—' : totals.streamed}
        </Text>
        <Text style={[styles.heroKick, {color: t.textMuted}]}>streams published</Text>

        {/* The bar strip. Takes the card's remaining height, so the card's own
            height is the only number deciding how tall the bars are. */}
        <View style={styles.chart}>
          {hasHistory ? (
            <WeekBars t={t} weeks={weeks} peak={peak} />
          ) : (
            <View style={styles.chartEmpty}>
              <Text style={[styles.emptyText, {color: t.textFaint}]}>
                {loading
                  ? ' '
                  : 'Your streaming activity will chart here after your first broadcast.'}
              </Text>
            </View>
          )}
        </View>

        {/* Foot: the delta against the previous six weeks, and the way in. */}
        <View style={styles.foot}>
          <Text style={[styles.footDelta, {color: t.accent}]} numberOfLines={1}>
            {loading || !delta.label ? `${totals.totalLabel} on air` : delta.label}
          </Text>
          <View style={styles.footOpen}>
            <Text style={[styles.footOpenText, {color: t.textMuted}]}>Open</Text>
            <ChevronRightIcon size={12} color={t.textMuted} />
          </View>
        </View>
      </TouchableOpacity>

      {/* The two former tabs, as pills. Content-sized and left-aligned: they are
          shortcuts, and a full-width button would read as this tab's primary
          action, which is creating a stream. */}
      <View style={styles.pills}>
        <Pill t={t} icon={<TeamsIcon size={15} color={t.textMuted} />} label="Teams" onPress={onOpenTeams} />
        <Pill t={t} icon={<ImageIcon size={15} color={t.textMuted} />} label="Media" onPress={onOpenMedia} />
      </View>
    </View>
  );
}

/**
 * Six weekly bars, oldest to newest.
 *
 * The newest bar is the accent one. A week with no matches still draws a
 * hairline stub rather than nothing — an absent bar and a zero bar look the
 * same, and only one of them tells you the week was counted.
 */
function WeekBars({t, weeks, peak}) {
  return (
    <View style={styles.bars}>
      {weeks.map(w => {
        const ratio = peak ? w.count / peak : 0;
        const newest = w.weeksAgo === 0;
        return (
          <View key={w.weeksAgo} style={styles.barCol}>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.bar,
                  {
                    // Percentage of the column, so the bars scale with the card
                    // rather than needing the chart measured first.
                    height: `${Math.max(3, Math.round(ratio * 100))}%`,
                    backgroundColor: newest ? t.accent : t.hairline,
                  },
                ]}
              />
            </View>
            <Text
              style={[styles.barTick, {color: newest ? t.accent : t.textFaint}]}
              numberOfLines={1}>
              {newest ? 'now' : `${w.weeksAgo}w`}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function Pill({t, icon, label, onPress}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.pill, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
      {icon}
      <Text style={[styles.pillLabel, {color: t.text}]}>{label}</Text>
    </TouchableOpacity>
  );
}
