import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  InteractionManager,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OverlayStackCanvas } from '../streaming/overlays';
import grassBg from '../../assets/images/padel-court-grass.jpg';
import { getSport, sampleScoreContext } from '../streaming/scoring';
import { listTemplates, deleteTemplate, subscribeTemplates, updateTemplate } from './data';
import { listMatches } from '../history/data';
import DashboardSection from './dashboard/DashboardSection';
import { ensureOnboardingStream, consumeFunnelHandoff } from '../onboarding/profile';
import { useAuth } from '../auth/AuthContext';
import { useSubscription } from '../billing/SubscriptionContext';
import { limitFor, planLabel } from '../billing/config';
import { PlatformGlyph } from '../streaming/platformIcons';
import { useTheme } from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  FrostedPanel,
  EmptyState,
  Button,
  IconButton,
  Reveal,
  PlusIcon,
  PlayIcon,
  LayersIcon,
  EditIcon,
  TrashIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  CheckIcon,
  TextField,
  SectionLabel,
  CloseIcon,
  MoreIcon,
  dialog,
} from '../../components/ui';
import { timeAgo } from '../../utils/time';
import styles from './TemplatesScreen.styles';
import useTabBarSpace from '../../navigation/useTabBarSpace';

// Home status filter tabs -> templates.status (0007). 'all' shows everything.
const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'draft', label: 'Drafts' },
  { id: 'previous', label: 'Previous' },
];

const STATUS_META = {
  live: { label: 'LIVE', tone: 'danger' },
  draft: { label: 'DRAFT', tone: 'muted' },
  previous: { label: 'PREVIOUS', tone: 'subtle' },
};

export default function TemplatesScreen({ navigation }) {
  // Room at the end of the list so the last row clears the floating tab bar.
  const tabBarSpace = useTabBarSpace();
  const { palette: t } = useTheme();
  const [templates, setTemplates] = useState([]);
  // Match history, for the dashboard's figures. Kept separate from `loading`:
  // the streams list must not wait on analytics, and analytics failing must not
  // take the list down with it — see loadMatches.
  const [matches, setMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');

  const { user } = useAuth();
  const { plan } = useSubscription();

  // First arrival after onboarding. The funnel's stream is created here (or was
  // already created during signup), and an account born in the funnel is then
  // walked straight into it — that stream is what they came to build, and the
  // free plan includes it, so there is nothing to sell on the way. The hub does
  // prompt for camera/mic on focus; for someone who just configured a
  // scoreboard that's the point of the screen, not an ambush.
  // `arrivedRef` guards the create; the persisted flag guards the navigation,
  // so later focuses, refreshes and launches never re-run either.
  const arrivedRef = useRef(false);
  const navigatedRef = useRef(false);
  const [handoffId, setHandoffId] = useState(null);

  const load = useCallback(async () => {
    try {
      const rows = await listTemplates();
      setTemplates(rows);

      if (!arrivedRef.current) {
        arrivedRef.current = true;
        // Fallback for every path into an account that didn't create the stream
        // during the funnel itself: skipped signup, email confirmation, logging
        // in later, or an insert that failed while offline. A no-op once the
        // stream exists, so it's safe on every launch.
        const res = await ensureOnboardingStream(user?.id);
        // Only a freshly created row is a full object worth prepending; one
        // created during onboarding is already in `rows`.
        if (res?.created) setTemplates(prev => [res.template, ...prev]);
        // No id means there was nothing to deliver (unfinished funnel) or the
        // insert failed offline — either way don't consume the one-shot handoff,
        // so the next launch can still try.
        setHandoffId(res?.template?.id ?? null);
      }
    } catch (e) {
      dialog.alert('Load failed', e?.message || 'Could not load streams.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  // The dashboard's data, loaded ALONGSIDE the streams rather than inside
  // `load`. Two reasons: the list should render the moment templates arrive
  // rather than waiting on a second query, and a history failure is not a
  // screen failure — the dashboard degrades to its empty state while the
  // streams below it work perfectly well. Hence no dialog on the way out; the
  // section simply has nothing to say.
  const loadMatches = useCallback(async () => {
    try {
      setMatches(await listMatches({limit: 200}));
    } catch {
      setMatches([]);
    } finally {
      setMatchesLoading(false);
    }
  }, []);

  // Post-signup handoff: open the stream the funnel built, once, over Home.
  // The flag is consumed immediately before navigating and nothing can bail out
  // in between, so it is never spent on a push that didn't happen.
  useEffect(() => {
    if (!handoffId || navigatedRef.current) return;
    navigatedRef.current = true;
    (async () => {
      if (!(await consumeFunnelHandoff())) return;
      InteractionManager.runAfterInteractions(() =>
        navigation.navigate('StreamDetail', { templateId: handoffId }),
      );
    })();
  }, [handoffId, navigation]);

  // Reload every time the screen focuses (after editor pushes new entries).
  useFocusEffect(useCallback(() => { load(); loadMatches(); }, [load, loadMatches]));

  // Realtime sync (FR-DA-05) — picks up changes made on another device.
  useEffect(() => subscribeTemplates(setTemplates), []);

  const handleUseTemplate = useCallback(
    tpl => {
      // Common (non-sport) templates skip team/scoring setup and go straight
      // to the common-overlay configurator.
      if (tpl.streamType === 'common') {
        navigation.navigate('CommonOverlays', {
          streamType: 'common',
          sourceTemplateId: tpl.id,
          prefill: {
            name: tpl.name,
            commonConfig: tpl.commonConfig,
            sponsors: tpl.sponsorLogos,
            overlayPosition: tpl.overlayPosition,
            streamPlatform: tpl.streamPlatform,
            streamHandle: tpl.streamHandle,
            videoWidth: tpl.videoWidth,
            videoHeight: tpl.videoHeight,
            videoFps: tpl.videoFps,
            videoBitrate: tpl.videoBitrate,
          },
        });
        return;
      }
      // Sports templates open the Stream Detail hub (overlays, scoring, Go Live).
      navigation.navigate('StreamDetail', { templateId: tpl.id });
    },
    [navigation],
  );

  const handleQuickStart = useCallback(
    () => navigation.navigate('StreamType', {}),
    [navigation],
  );

  // Quick rename/description edit — the full settings screen stays reachable
  // from inside the stream itself.
  const [editTpl, setEditTpl] = useState(null);
  const handleEditSaved = useCallback(patch => {
    setTemplates(prev => prev.map(x => (x.id === patch.id ? { ...x, ...patch } : x)));
    setEditTpl(null);
  }, []);

  // Card overflow menu — a centred modal (see StreamMenuModal below).
  const [menuTpl, setMenuTpl] = useState(null);

  const handleDelete = useCallback(tpl => {
    dialog.alert('Delete stream', `Delete "${tpl.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTemplate(tpl.id);
            setTemplates(prev => prev.filter(x => x.id !== tpl.id));
          } catch (e) {
            dialog.alert('Delete failed', e?.message || 'Could not delete stream.');
          }
        },
      },
    ]);
  }, []);

  // Counts per status, shown against each option in the filter sheet;
  // `visible` is the filtered list.
  const counts = useMemo(() => {
    const c = { all: templates.length, live: 0, draft: 0, previous: 0 };
    for (const tpl of templates) {
      const s = tpl.status || 'draft';
      if (c[s] != null) c[s] += 1;
    }
    return c;
  }, [templates]);

  const visible = useMemo(
    () =>
      statusFilter === 'all'
        ? templates
        : templates.filter(tpl => (tpl.status || 'draft') === statusFilter),
    [templates, statusFilter],
  );

  const statusBadgeColor = useCallback(
    tone =>
      tone === 'danger' ? t.danger : tone === 'subtle' ? t.textFaint : t.info,
    [t],
  );

  const { width: winW } = useWindowDimensions();
  const cardW = winW - 40; // list padding 20 each side

  // EVERY stream opens as a full card with its own overlay preview — the whole
  // point of the band is seeing what each stream will put on air, and only the
  // lead one used to get it while the rest collapsed to name-and-badge rows.
  //
  // The list still is not perfectly even (see the note in CLAUDE.md about
  // uniform lists): a live stream sorts to the front and takes the raised
  // level-2 treatment, and everything behind it sits a level flatter.
  const ordered = useMemo(() => {
    if (!visible.length) return [];
    const liveIdx = visible.findIndex(x => (x.status || 'draft') === 'live');
    if (liveIdx <= 0) return visible;
    return [visible[liveIdx], ...visible.filter((_, i) => i !== liveIdx)];
  }, [visible]);

  // Plan gate for creating streams. At the limit → upsell into the paywall.
  const guardCreate = useCallback(() => {
    const limit = limitFor(plan, 'streams');
    if (templates.length >= limit) {
      dialog.alert(
        'Stream limit reached',
        `The ${planLabel(plan)} plan includes ${limit} stream${limit === 1 ? '' : 's'}. Upgrade to create more.`,
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'View plans', onPress: () => navigation.navigate('Paywall') },
        ],
      );
      return false;
    }
    return true;
  }, [plan, templates.length, navigation]);

  // Status filter — a header dropdown rather than a row of chips. Four chips
  // sat permanently between the title and the first card, spending a full band
  // of vertical space on a control that is set once and rarely changed; the
  // dropdown states the current filter in the same space the header already
  // occupies and puts the choice in a sheet.
  const [filterOpen, setFilterOpen] = useState(false);
  const activeTab = STATUS_TABS.find(x => x.id === statusFilter) ?? STATUS_TABS[0];

  const headerRight = (
    <>
      {templates.length > 0 ? (
        <TouchableOpacity
          onPress={() => setFilterOpen(true)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Filter: ${activeTab.label}. Change filter`}
          style={[
            styles.filterBtn,
            { backgroundColor: t.surfaceMuted, borderColor: t.hairline },
            statusFilter !== 'all' && { borderColor: t.accent },
          ]}>
          <Text
            style={[
              styles.filterBtnLabel,
              { color: statusFilter === 'all' ? t.textMuted : t.accent },
            ]}
            numberOfLines={1}>
            {activeTab.label}
          </Text>
          <ChevronDownIcon size={15} color={t.textFaint} />
        </TouchableOpacity>
      ) : null}
      <IconButton
        icon={<PlusIcon color={t.text} />}
        accessibilityLabel="New stream"
        onPress={() => guardCreate() && navigation.navigate('TemplateEditor')}
      />
    </>
  );

  return (
    <Screen backdrop tabBar>
      <ScreenHeader
        align="left"
        title="Your Streams"
        subtitle="Create a stream, add overlays, go live."
        right={headerRight}
      />

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.list, {paddingBottom: tabBarSpace}]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
                loadMatches();
              }}
              tintColor={t.accent}
            />
          }>
          {/* THE DASHBOARD, ABOVE THE LIST. It is not gated on there being any
              streams: a first-run user needs the Teams and Media shortcuts —
              which used to be bottom tabs — just as much as a returning one,
              and the section says for itself that no matches have happened
              yet. That is why the old whole-screen EmptyState below became one
              of the list's states instead of a branch around it. */}
          <DashboardSection
            matches={matches}
            loading={matchesLoading}
            t={t}
            onOpenAnalytics={() => navigation.navigate('Analytics')}
            onOpenTeams={() => navigation.navigate('Teams')}
            onOpenMedia={() => navigation.navigate('Media')}
          />

          {templates.length === 0 ? (
            <EmptyState
              icon={<LayersIcon size={40} color={t.accent} strokeWidth={1.75} />}
              title="No streams yet"
              subtitle="Name it, pick your sport, and you're in — teams, overlays and scoring live inside the stream.">
              <Button
                size="lg"
                label="Create your first stream"
                onPress={() => guardCreate() && navigation.navigate('TemplateEditor')}
              />
            </EmptyState>
          ) : visible.length === 0 ? (
            <View style={styles.emptyFilterWrap}>
              <Text style={[styles.emptyFilterText, { color: t.textSubtle }]}>
                No {statusFilter === 'all' ? '' : `${statusFilter} `}streams here yet.
              </Text>
            </View>
          ) : null}
          {ordered.map((tpl, i) => (
            <Reveal key={tpl.id} delay={Math.min(i, 6) * 45}>
              <StreamCard
                tpl={tpl}
                t={t}
                width={cardW}
                lead={i === 0}
                statusBadgeColor={statusBadgeColor}
                onOpen={() => handleUseTemplate(tpl)}
                onMenu={() => setMenuTpl(tpl)}
              />
            </Reveal>
          ))}
          {/* <Button
            variant="secondary"
            label="Quick start (don't save)"
            onPress={handleQuickStart}
            style={styles.quickBtn}
          /> */}
        </ScrollView>
      )}

      <FilterSheet
        visible={filterOpen}
        t={t}
        counts={counts}
        selected={statusFilter}
        onSelect={id => {
          setStatusFilter(id);
          setFilterOpen(false);
        }}
        onClose={() => setFilterOpen(false)}
      />

      <EditStreamModal
        tpl={editTpl}
        t={t}
        onClose={() => setEditTpl(null)}
        onSaved={handleEditSaved}
      />

      <StreamMenuModal
        tpl={menuTpl}
        t={t}
        onClose={() => setMenuTpl(null)}
        onOpen={tpl => {
          setMenuTpl(null);
          handleUseTemplate(tpl);
        }}
        onEdit={tpl => {
          setMenuTpl(null);
          setEditTpl(tpl);
        }}
        onDelete={tpl => {
          setMenuTpl(null);
          handleDelete(tpl);
        }}
      />

    </Screen>
  );
}

// Stream card: a broadcast-style preview band showing this stream's REAL
// overlay stack (the exact layers built in Stream Detail), then the matchup
// and settings. Tapping opens it; the footer holds open/edit/delete.
function StreamCard({ tpl, t, width, lead = false, statusBadgeColor, onOpen, onMenu }) {
  const isCommonTpl = tpl.streamType === 'common';

  // Same compositor the hub preview and the burn-in pipeline use, so the card
  // matches what the user built. data.js synthesises a one-element stack from
  // the legacy scoreboard column for rows predating the stack, so this is
  // always populated for sports streams.
  const stack = useMemo(
    () => (Array.isArray(tpl.overlays) ? tpl.overlays.filter(o => o.visible !== false) : []),
    [tpl.overlays],
  );
  const previewContext = useMemo(
    () => ({
      // Sample score straight from the sport's own engine, so the preview's
      // score boxes are the ones the live board will actually draw.
      ...sampleScoreContext(tpl.sport),
      teamA: tpl.teamA || 'Team A',
      teamB: tpl.teamB || 'Team B',
      flagA: tpl.flagA,
      flagB: tpl.flagB,
      teamAColor: tpl.teamAColor || null,
      teamBColor: tpl.teamBColor || null,
      logoA: tpl.teamALogoUrl || null,
      logoB: tpl.teamBLogoUrl || null,
      seedA: tpl.seedA,
      seedB: tpl.seedB,
      sponsors: tpl.sponsorLogos || [],
    }),
    [tpl],
  );
  const status = STATUS_META[tpl.status];
  const isLive = tpl.status === 'live';

  // One quiet line instead of a wrapping row of bordered grey pills. Three
  // pills for "Padel / Golden Point / Best of 3" gave settings the same
  // prominence as the team names, and a card that shows every column it has is
  // a card nobody decided anything about.
  const meta = (isCommonTpl
    ? ['Common stream']
    : [
      getSport(tpl.sport)?.label,
      `Best of ${tpl.setsToWin * 2 - 1}`,
      tpl.goldenPoint ? 'Golden point' : null,
    ]
  ).filter(Boolean);
  const lastRun = tpl.lastStreamedAt
    ? `Streamed ${timeAgo(tpl.lastStreamedAt)}`
    : 'Never streamed';

  return (
    <Card
      padded={false}
      // Level 2 is for the single most important thing on a screen, so only the
      // lead card gets it; the rest sit flush at level 1 on the plain surface.
      // Handing a whole list level 2 is how a screen ends up with a shadow on
      // everything and hierarchy from none of it.
      level={lead ? 2 : 1}
      style={[
        styles.card,
        {
          backgroundColor: lead ? t.elevated : t.surface,
          borderColor: t.hairline,
          shadowColor: t.shadow,
        },
        isLive && { borderColor: t.danger },
      ]}>
      <TouchableOpacity activeOpacity={0.85} onPress={onOpen}>
        {/* Preview band — the actual board, composited over a broadcast-dark
            stage so it reads like a video frame. */}
        <View
          style={[
            styles.previewBand,
            { height: Math.round((width * 9) / 16), borderBottomColor: t.hairline },
          ]}>
          <ImageBackground
            source={grassBg}
            style={StyleSheet.absoluteFill}
            imageStyle={styles.previewBgImage}
          />
          {isCommonTpl ? (
            <View style={styles.previewFallback}>
              <LayersIcon size={26} color={t.textFaint} strokeWidth={1.75} />
              <Text style={[styles.previewFallbackText, { color: t.textFaint }]}>Common graphics</Text>
            </View>
          ) : stack.length ? (
            <OverlayStackCanvas stack={stack} context={previewContext} width={width} fillParent />
          ) : (
            <View style={styles.previewFallback}>
              <LayersIcon size={26} color={t.textFaint} strokeWidth={1.75} />
              <Text style={[styles.previewFallbackText, { color: t.textFaint }]}>No overlays yet</Text>
            </View>
          )}

          {status ? (
            <View style={[styles.statusBadge, { backgroundColor: statusBadgeColor(status.tone) }]}>
              {isLive ? <View style={[styles.liveDot, { backgroundColor: t.accentOn }]} /> : null}
              <Text style={[styles.statusText, { color: t.accentOn }]}>{status.label}</Text>
            </View>
          ) : null}

          {tpl.streamPlatform ? (
            <View style={[styles.platBadge, { backgroundColor: t.elevated, borderColor: t.hairline }]}>
              <PlatformGlyph id={tpl.streamPlatform} size={15} accent={t.accent} />
            </View>
          ) : null}
        </View>

        <View style={styles.cardBody}>
          {/* Title + overflow menu */}
          <View style={styles.titleRow}>
            <View style={styles.titleWrap}>
              <Text style={[styles.cardName, { color: t.text }]} numberOfLines={1}>
                {tpl.name}
              </Text>
              {tpl.description ? (
                <Text style={[styles.cardDesc, { color: t.textSubtle }]} numberOfLines={1}>
                  {tpl.description}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              onPress={onMenu}
              accessibilityRole="button"
              accessibilityLabel="Stream options"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={[styles.menuBtn, { borderColor: t.hairline }]}>
              <MoreIcon size={18} color={t.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Matchup — crest + name stacked either side of a VS medallion */}
          {!isCommonTpl ? (
            <View style={[styles.matchRow, { borderTopColor: t.hairline }]}>
              <TeamSide name={tpl.teamA} logo={tpl.teamALogoUrl} color={tpl.teamAColor} t={t} />
              <Text style={[styles.vsText, { color: t.textFaint }]}>VS</Text>
              <TeamSide name={tpl.teamB} logo={tpl.teamBLogoUrl} color={tpl.teamBColor} t={t} />
            </View>
          ) : null}

          <Text style={[styles.metaLine, { color: t.textFaint }]} numberOfLines={1}>
            {[...meta, lastRun].join('  ·  ')}
          </Text>
        </View>
      </TouchableOpacity>

    </Card>
  );
}

// Status filter sheet, opened from the header dropdown. Same slide-up panel as
// the ⋯ menu below (grabber, title row, close) so the screen has ONE sheet
// idiom rather than a second, subtly different one.
//
// Every option is listed with its count — including the empty ones, greyed but
// still selectable. Hiding a zero would make the sheet's contents change shape
// between openings, and "Live (0)" is itself the answer to "is anything live?".
function FilterSheet({ visible, t, counts, selected, onSelect, onClose }) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.sheetFill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}
          onPress={onClose}
          accessibilityLabel="Dismiss"
        />
        <View style={styles.sheetKav} pointerEvents="box-none">
          <FrostedPanel
            style={[
              styles.sheetPanel,
              {
                borderColor: t.hairline,
                paddingBottom: insets.bottom + 16,
              },
            ]}>
            <View style={[styles.sheetGrabber, { backgroundColor: t.border }]} />
            <View style={styles.sheetTitleRow}>
              <Text style={[styles.sheetTitle, { color: t.text }]}>Show</Text>
              <TouchableOpacity
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={[styles.sheetClose, { backgroundColor: t.surfaceMuted, borderColor: t.hairline }]}>
                <CloseIcon size={17} color={t.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.menuRows}>
              {STATUS_TABS.map(tab => {
                const on = selected === tab.id;
                const n = counts[tab.id] ?? 0;
                return (
                  <TouchableOpacity
                    key={tab.id}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => onSelect(tab.id)}
                    style={[
                      styles.filterRow,
                      { backgroundColor: t.surfaceMuted, borderColor: on ? t.accent : t.hairline },
                    ]}>
                    <Text
                      style={[
                        styles.filterRowLabel,
                        { color: n === 0 && !on ? t.textFaint : t.text },
                      ]}>
                      {tab.label}
                    </Text>
                    <Text style={[styles.filterRowCount, { color: t.textSubtle }]}>{n}</Text>
                    {on ? <CheckIcon size={18} color={t.accent} /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </FrostedPanel>
        </View>
      </View>
    </Modal>
  );
}

// NOTE: `StreamRow` — the compact one-line row that used to render every
// stream after the lead card — was removed when the list moved to showing all
// of them open. It is in git history if a denser mode is ever wanted; the
// hierarchy it provided now comes from Card `level` instead (see StreamCard).
// `RowCrest`, the overlapping mini-crest pair it used, went with it.

// One side of the matchup: crest (or colour disc / monogram) above the name.
function TeamSide({ name, logo, color, t }) {
  const label = name || 'TBC';
  return (
    <View style={styles.teamSide}>
      {logo ? (
        <Image source={{ uri: logo }} style={[styles.teamCrest, { borderColor: t.hairline }]} />
      ) : (
        <View
          style={[
            styles.teamCrest,
            styles.teamCrestMono,
            { backgroundColor: color || t.elevated, borderColor: t.hairline },
          ]}>
          {!color ? (
            <Text style={[styles.teamInitial, { color: t.textSubtle }]}>
              {label.trim().charAt(0).toUpperCase()}
            </Text>
          ) : null}
        </View>
      )}
      <Text style={[styles.teamName, { color: t.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

// Rename / re-describe a stream without opening the full settings screen.
// Writes only those two fields (updateTemplate is a partial patch, so nothing
// else on the record is touched).
function EditStreamModal({ tpl, t, onClose, onSaved }) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (tpl) {
      setName(tpl.name || '');
      setDescription(tpl.description || '');
      setBusy(false);
    }
  }, [tpl]);

  if (!tpl) return null;

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      dialog.alert('Missing name', 'Give your stream a name.');
      return;
    }
    setBusy(true);
    try {
      const patch = { name: trimmed, description: description.trim() || null };
      await updateTemplate(tpl.id, patch);
      onSaved({ id: tpl.id, ...patch });
    } catch (e) {
      dialog.alert('Save failed', e?.message || 'Could not save changes.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={busy ? undefined : onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.sheetFill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}
          onPress={busy ? undefined : onClose}
          accessibilityLabel="Dismiss"
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          pointerEvents="box-none"
          style={styles.sheetKav}>
          <FrostedPanel
            style={[
              styles.sheetPanel,
              {
                borderColor: t.hairline,
                paddingBottom: insets.bottom + 16,
              },
            ]}>
            <View style={[styles.sheetGrabber, { backgroundColor: t.border }]} />
            <View style={styles.sheetTitleRow}>
              <Text style={[styles.sheetTitle, { color: t.text }]}>Edit details</Text>
              <TouchableOpacity
                onPress={onClose}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={[styles.sheetClose, { backgroundColor: t.surfaceMuted, borderColor: t.hairline }]}>
                <CloseIcon size={17} color={t.textMuted} />
              </TouchableOpacity>
            </View>

            <SectionLabel tone="sub">Stream name</SectionLabel>
            <TextField
              value={name}
              onChangeText={setName}
              placeholder="e.g. Tuesday Club Match"
              autoCapitalize="words"
              autoFocus
              editable={!busy}
            />

            <SectionLabel tone="sub">Description</SectionLabel>
            <TextField
              value={description}
              onChangeText={setDescription}
              placeholder="Optional"
              editable={!busy}
            />

            <Button
              variant="primary"
              size="lg"
              label="Save changes"
              onPress={save}
              loading={busy}
              style={styles.sheetCta}
            />
          </FrostedPanel>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

// Bottom-sheet action menu for a stream card's ⋯ button. Slides up from the
// bottom like the app's other sheets (quick create, pickers), with a grabber,
// safe-area padding and icon rows.
function StreamMenuModal({ tpl, t, onClose, onOpen, onEdit, onDelete }) {
  const insets = useSafeAreaInsets();
  if (!tpl) return null;
  const isLive = tpl.status === 'live';
  const rows = [
    {
      key: 'open',
      icon: <PlayIcon size={19} color={t.accent} strokeWidth={2.2} />,
      label: isLive ? 'Resume stream' : 'Open stream',
      sub: 'Overlays, players, scoring and go live',
      onPress: () => onOpen(tpl),
    },
    {
      key: 'edit',
      icon: <EditIcon size={19} color={t.accent} />,
      label: 'Edit details',
      sub: 'Rename or change the description',
      onPress: () => onEdit(tpl),
    },
    {
      key: 'delete',
      icon: <TrashIcon size={19} color={t.danger} />,
      label: 'Delete stream',
      sub: 'Remove this stream permanently',
      danger: true,
      tint: 'transparent',
      onPress: () => onDelete(tpl),
    },
  ];

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.sheetFill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}
          onPress={onClose}
          accessibilityLabel="Dismiss"
        />
        <View style={styles.sheetKav} pointerEvents="box-none">
          <FrostedPanel
            style={[
              styles.sheetPanel,
              {
                borderColor: t.hairline,
                paddingBottom: insets.bottom + 16,
              },
            ]}>
            <View style={[styles.sheetGrabber, { backgroundColor: t.border }]} />
            <View style={styles.sheetTitleRow}>
              <Text style={[styles.sheetTitle, { color: t.text }]} numberOfLines={1}>
                {tpl.name || 'Stream'}
              </Text>
              <TouchableOpacity
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={[styles.sheetClose, { backgroundColor: t.surfaceMuted, borderColor: t.hairline }]}>
                <CloseIcon size={17} color={t.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.menuRows}>
              {rows.map(r => (
                <TouchableOpacity
                  key={r.key}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  onPress={r.onPress}
                  style={[styles.menuRow, { backgroundColor: t.surfaceMuted, borderColor: t.hairline }]}>
                  <View
                    style={[
                      styles.menuIcon,
                      { backgroundColor: r.tint || t.glowSoft, borderColor: t.hairline },
                    ]}>
                    {r.icon}
                  </View>
                  <View style={styles.menuRowText}>
                    <Text style={[styles.menuLabel, { color: r.danger ? t.danger : t.text }]}>
                      {r.label}
                    </Text>
                    <Text style={[styles.menuSub, { color: t.textSubtle }]} numberOfLines={1}>
                      {r.sub}
                    </Text>
                  </View>
                  <ChevronRightIcon size={17} color={t.textFaint} />
                </TouchableOpacity>
              ))}
            </View>
          </FrostedPanel>
        </View>
      </View>
    </Modal>
  );
}

