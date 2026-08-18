import React, {useCallback, useMemo, useState} from 'react';
import {View, Text, ScrollView, ActivityIndicator, RefreshControl, TouchableOpacity} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Screen, ScreenHeader, EmptyState} from '../../components/ui';
import {HistoryIcon} from '../../components/ui/icons';
import {useTheme} from '../../theme/ThemeContext';
import {listMatches} from './data';
import {
  RANGES,
  activityByWeek,
  destinationStats,
  formatDuration,
  matchSubtitle,
  matchTitle,
  periodDelta,
  rangeById,
  recentMatches,
  streamingTotals,
  withinRange,
} from './analytics';
import styles from './AnalyticsScreen.styles';

// Weekly bars over the range, so the strip stays readable at 90 days where one
// bar per day would be ninety hairlines.
const BAR_COUNT = {'7D': 7, '30D': 6, '90D': 12};

/**
 * The full picture, on its own screen.
 *
 * Built to the "SIGNAL" design handoff: a segmented range control, a hero card
 * whose headline is a very large tabular number with its delta beside it, a bar
 * strip with the peak picked out, per-platform rows carrying a share bar and
 * mini stats, and the stream log underneath.
 *
 * WHAT THE DESIGN ASKED FOR THAT THIS APP CANNOT ANSWER. The prototype's
 * platform rows show views, watch time, average CCV and new followers; the
 * `matches` table has none of those, and a dashboard that estimates is one
 * nobody can act on. The rows carry what is real and derivable instead —
 * streams, time on air, average length — in exactly the design's three-cell
 * grid. Everything else (range control, delta vs prior, peak-highlighted bars,
 * share bars, log rows) maps across unchanged.
 *
 * All arithmetic lives in the pure module `analytics.js`; this screen lays out
 * its results and computes nothing but bar heights.
 */
export default function AnalyticsScreen({navigation}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rangeId, setRangeId] = useState('30D');
  // Tapping a platform focuses the log on it — the design's `p.focus`.
  const [focus, setFocus] = useState(null);

  const load = useCallback(async () => {
    try {
      setMatches(await listMatches({limit: 500}));
    } catch {
      // A history that will not load is an empty screen with an explanation,
      // never a dialog: nothing here is an action the user was part-way
      // through, so there is nothing to retry or undo.
      setMatches([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const range = rangeById(rangeId);
  const view = useMemo(() => {
    const scoped = withinRange(matches, {days: range.days});
    return {
      scoped,
      totals: streamingTotals(scoped),
      delta: periodDelta(matches, {days: range.days}),
      platforms: destinationStats(scoped),
      // Bars are cut from the FULL history rather than the scoped list, because
      // a bucket wider than a day still has to see matches the range's own
      // edge would have trimmed.
      bars: activityByWeek(matches, {
        weeks: BAR_COUNT[range.id] ?? 6,
      }),
    };
  }, [matches, range.days, range.id]);

  const {totals, delta, platforms, scoped} = view;
  const peak = view.bars.reduce((n, b) => Math.max(n, b.count), 0);
  const log = useMemo(
    () => recentMatches(focus ? scoped.filter(m => m.streamedTo === focus) : scoped, 12),
    [scoped, focus],
  );

  const bottomSpace = Math.max(insets.bottom, 16) + 12;
  const surface = {backgroundColor: t.surfaceMuted, borderColor: t.hairline};

  return (
    <Screen backdrop>
      <ScreenHeader
        align="left"
        title="Analytics"
        subtitle="Everything you have streamed."
        onBack={() => navigation.goBack()}
      />

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      ) : totals.matches === 0 && matches.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon size={40} color={t.accent} strokeWidth={1.75} />}
          title="Nothing to report yet"
          subtitle="Finish a broadcast and your totals, platforms and stream log will show up here."
        />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, {paddingBottom: bottomSpace}]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={t.accent}
            />
          }>
          {/* Range. Changing it re-scopes every figure below, which is the whole
              contract of the control — nothing on this screen ignores it. */}
          <View style={[styles.segw, surface]}>
            {RANGES.map(r => {
              const on = r.id === range.id;
              return (
                <TouchableOpacity
                  key={r.id}
                  onPress={() => setRangeId(r.id)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{selected: on}}
                  accessibilityLabel={`Last ${r.word}`}
                  style={[styles.segBtn, on && {backgroundColor: t.accent}]}>
                  <Text style={[styles.segLabel, {color: on ? t.accentOn : t.textMuted}]}>
                    {r.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Hero: the headline number, its delta, and the shape over time. */}
          <View style={[styles.card, surface]}>
            <Text style={[styles.kick, {color: t.textMuted}]}>
              Streams published · {range.word}
            </Text>
            <View style={styles.heroRow}>
              <Text style={[styles.heroNum, {color: t.text}]}>{totals.streamed}</Text>
              {delta.label ? (
                <Text style={[styles.heroDelta, {color: t.accent}]}>{delta.label}</Text>
              ) : null}
            </View>
            <Text style={[styles.kick, {color: t.textFaint}]}>
              {totals.averageSec > 0
                ? `${formatDuration(totals.averageSec)} average · ${totals.totalLabel} on air`
                : `${totals.totalLabel} on air`}
            </Text>

            <View style={styles.bars}>
              {view.bars.map(b => {
                const isPeak = peak > 0 && b.count === peak;
                return (
                  <View key={b.weeksAgo} style={styles.barCol}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: `${peak ? Math.max(4, Math.round((b.count / peak) * 100)) : 4}%`,
                          // The design picks the PEAK out in accent, not the
                          // newest: the question a bar strip answers is "when
                          // were we busiest", and the newest bar is already
                          // labelled by its position.
                          backgroundColor: isPeak ? t.accent : t.hairline,
                        },
                      ]}
                    />
                  </View>
                );
              })}
            </View>
            <View style={styles.barAxis}>
              <Text style={[styles.kick, {color: t.textFaint}]}>
                {barSpanLabel(range.id)}
              </Text>
              <Text style={[styles.kick, {color: t.textFaint}]}>now</Text>
            </View>
          </View>

          {/* Per-platform. Tapping one focuses the log below it. */}
          {platforms.length ? (
            <>
              <View style={styles.sectionHead}>
                <Text style={[styles.kick, {color: t.textMuted}]}>Streams per platform</Text>
                <Text style={[styles.kick, {color: t.textFaint}]}>
                  {focus ? 'focused' : 'all'}
                </Text>
              </View>
              <View style={styles.rows}>
                {platforms.map((p, i) => {
                  const on = focus === p.key;
                  const tint = i === 0 ? t.accent : t.textFaint;
                  return (
                    <TouchableOpacity
                      key={p.key}
                      onPress={() => setFocus(f => (f === p.key ? null : p.key))}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityState={{selected: on}}
                      accessibilityLabel={`${p.key}, ${p.count} streams. Focus the log`}
                      style={[
                        styles.row,
                        surface,
                        on && {borderColor: t.accent},
                      ]}>
                      <View style={styles.rowHead}>
                        <View style={styles.rowName}>
                          <View style={[styles.dot, {backgroundColor: tint}]} />
                          <Text style={[styles.rowTitle, {color: t.text}]}>{p.key}</Text>
                        </View>
                        <Text style={[styles.rowCount, {color: t.text}]}>{p.count}</Text>
                      </View>
                      <View style={[styles.track, {backgroundColor: t.hairline}]}>
                        <View style={[styles.fill, {width: `${p.share}%`, backgroundColor: tint}]} />
                      </View>
                      <View style={styles.mini}>
                        <Mini t={t} label="Share" value={`${p.share}%`} />
                        <Mini t={t} label="On air" value={formatDuration(p.sec)} />
                        <Mini t={t} label="Avg / stream" value={formatDuration(p.avgSec)} />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}

          {/* The log. Reflects the focus above, and says so. */}
          <View style={styles.sectionHead}>
            <Text style={[styles.kick, {color: t.textMuted}]}>
              Stream log · {log.length}
              {focus ? ` on ${focus}` : ''}
            </Text>
          </View>
          <View style={styles.rows}>
            {log.length ? (
              log.map((m, i) => (
                <View key={m.id ?? i} style={[styles.logRow, surface]}>
                  <View style={styles.logTop}>
                    <Text style={[styles.logTitle, {color: t.text}]} numberOfLines={1}>
                      {matchTitle(m)}
                    </Text>
                    <Text style={[styles.logValue, {color: t.text}]}>
                      {formatDuration(m.durationSec)}
                    </Text>
                  </View>
                  <Text style={[styles.logMeta, {color: t.textFaint}]} numberOfLines={1}>
                    {matchSubtitle(m)}
                  </Text>
                </View>
              ))
            ) : (
              <View style={[styles.logRow, surface]}>
                <Text style={[styles.logMeta, {color: t.textFaint}]}>
                  Nothing in the last {range.word}
                  {focus ? ` on ${focus}` : ''}.
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}

function Mini({t, label, value}) {
  return (
    <View style={styles.miniCell}>
      <Text style={[styles.miniLabel, {color: t.textFaint}]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.miniValue, {color: t.text}]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** What the left end of the bar strip covers, in the design's kicker voice. */
function barSpanLabel(id) {
  if (id === '7D') return '7 weeks';
  if (id === '90D') return '12 weeks';
  return '6 weeks';
}
