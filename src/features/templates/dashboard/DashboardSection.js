import React, {useMemo, useState} from 'react';
import {View, Text, TouchableOpacity, ScrollView, useWindowDimensions} from 'react-native';
import {ChevronRightIcon, ImageIcon, TeamsIcon} from '../../../components/ui/icons';
import {activityByWeek, formatDuration, periodDelta, streamingTotals} from '../../history/analytics';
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
 * at). This is the middle — about a third of the screen, carrying the figures
 * worth quoting and a chart that answers a question a number cannot: are we
 * streaming more or less than we were?
 *
 * THREE PAGES, ONE CARD. Streams published, time on air, and average length
 * are the three numbers the full Analytics screen leads with. They share one
 * card so the dashboard stays one widget, and swipe between them so none of
 * the three has to share a row and shrink. The header ("Analytics / 6 weeks")
 * stays put — it is true of every page — and only the figure, its chart and
 * its footnote turn.
 *
 * THE CHART IS THE POINT. Six weekly bars, because this app is used on match
 * nights: seven daily bars would be five empty ones and a spike, which reads as
 * "nothing happening" rather than as a weekly rhythm. Streams and average
 * scale by count; time on air scales by seconds, so the shape answers the
 * question that page is asking.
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
  // Inner size of the pager slot. Paging needs an exact page width AND height;
  // the window is the wrong width because this section is already inset by the
  // list's padding, and a horizontal ScrollView will not stretch its children
  // to fill leftover height on its own. Gated on width > 0 for the same reason
  // Go Live's pager is: a paged ScrollView with zero-width pages snaps to nothing.
  const [slot, setSlot] = useState({w: 0, h: 0});
  const [page, setPage] = useState(0);
  const pageW = slot.w;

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
  // quiet season into six identical stubs. Count and seconds are peaked
  // separately so a long quiet stream cannot flatten a busy short one, and
  // vice versa.
  const peakCount = weeks.reduce((n, w) => Math.max(n, w.count), 0);
  const peakSec = weeks.reduce((n, w) => Math.max(n, w.sec), 0);
  const hasHistory = totals.matches > 0;

  const pages = useMemo(() => {
    const dash = loading ? '—' : null;
    return [
      {
        id: 'streams',
        hero: dash ?? String(totals.streamed),
        kick: 'streams published',
        foot: loading || !delta.label ? `${totals.totalLabel} on air` : delta.label,
        valueKey: 'count',
        peak: peakCount,
      },
      {
        id: 'air',
        hero: dash ?? totals.totalLabel,
        kick: 'on air',
        foot:
          totals.averageSec > 0
            ? `${formatDuration(totals.averageSec)} average`
            : `${totals.streamed} streams`,
        valueKey: 'sec',
        peak: peakSec,
      },
      {
        id: 'average',
        hero: dash ?? (totals.averageSec > 0 ? formatDuration(totals.averageSec) : '0s'),
        kick: 'average length',
        foot: `${totals.streamed} streams`,
        valueKey: 'count',
        peak: peakCount,
      },
    ];
  }, [loading, totals, delta.label, peakCount, peakSec]);

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.card,
          {height: cardH, backgroundColor: t.surfaceMuted, borderColor: t.hairline},
        ]}>
        {/* Kicker row: what this is, and the window it covers. Stays put while
            the pages underneath it swipe — it is true of every figure. */}
        <TouchableOpacity
          onPress={onOpenAnalytics}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Open analytics"
          style={styles.head}>
          <Text style={[styles.headTitle, {color: t.textMuted}]}>Analytics</Text>
          <Text style={[styles.headRange, {color: t.textFaint}]}>{WEEKS} weeks</Text>
        </TouchableOpacity>

        <View
          style={styles.pagerSlot}
          onLayout={e => {
            const w = Math.round(e.nativeEvent.layout.width);
            const h = Math.round(e.nativeEvent.layout.height);
            if (w > 0 && (w !== slot.w || h !== slot.h)) setSlot({w, h});
          }}>
          {pageW > 0 && slot.h > 0 ? (
            <ScrollView
              horizontal
              pagingEnabled
              nestedScrollEnabled
              directionalLockEnabled
              showsHorizontalScrollIndicator={false}
              style={styles.pager}
              onScroll={e => {
                const i = Math.round(e.nativeEvent.contentOffset.x / pageW);
                if (i !== page && i >= 0 && i < pages.length) setPage(i);
              }}
              scrollEventThrottle={16}
              accessibilityLabel="Analytics pages"
              accessibilityHint="Swipe for streams, time on air, and average length">
              {pages.map(p => (
                <StatPage
                  key={p.id}
                  t={t}
                  page={p}
                  width={pageW}
                  height={slot.h}
                  weeks={weeks}
                  hasHistory={hasHistory}
                  loading={loading}
                  onPress={onOpenAnalytics}
                />
              ))}
            </ScrollView>
          ) : null}
        </View>

        <View style={styles.dots} accessibilityElementsHidden>
          {pages.map((p, i) => (
            <View
              key={p.id}
              style={[
                styles.dot,
                {backgroundColor: i === page ? t.accent : t.hairline},
              ]}
            />
          ))}
        </View>
      </View>

      {/* The two former tabs, as equal-width buttons. They used to hug their
          labels and sit left, which made Media the smaller of the two and both
          of them read as chips rather than as the pair of destinations they
          are. Stretching them onto one row is the same treatment the analytics
          range control uses for 7D/30D/90D — equal flex, so neither label
          wins. */}
      <View style={styles.pills}>
        <Pill t={t} icon={<TeamsIcon size={15} color={t.textMuted} />} label="Teams" onPress={onOpenTeams} />
        <Pill t={t} icon={<ImageIcon size={15} color={t.textMuted} />} label="Media" onPress={onOpenMedia} />
      </View>
    </View>
  );
}

/**
 * One figure, its kicker, the six-week shape it came from, and the way in.
 *
 * Press opens the full Analytics screen. The page is a TouchableOpacity
 * INSIDE the pager, never wrapping it: wrapping a horizontal ScrollView in a
 * pressable is how a swipe becomes a tap.
 */
function StatPage({t, page, width, height, weeks, hasHistory, loading, onPress}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Analytics. ${page.hero} ${page.kick}`}
      style={{width, height}}>
      {/* THE NUMBER IS THE CARD, which is the design's whole idea for this
          widget: one figure large enough to read across a room, its meaning
          underneath in a micro-kicker, and the shape it came from below that.
          Tabular so the digits do not jitter when history reloads. A duration
          ("4h 12m") is longer than a count, so the face is allowed to shrink
          rather than wrap onto a second line that would shove the chart. */}
      <Text
        style={[styles.hero, {color: t.text}]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.55}>
        {page.hero}
      </Text>
      <Text style={[styles.heroKick, {color: t.textMuted}]}>{page.kick}</Text>

      {/* The bar strip. Takes the page's remaining height, so the card's own
          height is the only number deciding how tall the bars are. */}
      <View style={styles.chart}>
        {hasHistory ? (
          <WeekBars t={t} weeks={weeks} peak={page.peak} valueKey={page.valueKey} />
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

      <View style={styles.foot}>
        <Text style={[styles.footDelta, {color: t.accent}]} numberOfLines={1}>
          {page.foot}
        </Text>
        <View style={styles.footOpen}>
          <Text style={[styles.footOpenText, {color: t.textMuted}]}>Open</Text>
          <ChevronRightIcon size={12} color={t.textMuted} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Six weekly bars, oldest to newest.
 *
 * The newest bar is the accent one. A week with no matches still draws a
 * hairline stub rather than nothing — an absent bar and a zero bar look the
 * same, and only one of them tells you the week was counted.
 *
 * `valueKey` is `count` or `sec` so the streams page and the time-on-air page
 * can share the strip without agreeing about what "busy" means.
 */
function WeekBars({t, weeks, peak, valueKey = 'count'}) {
  return (
    <View style={styles.bars}>
      {weeks.map(w => {
        const value = w[valueKey] || 0;
        const ratio = peak ? value / peak : 0;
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
