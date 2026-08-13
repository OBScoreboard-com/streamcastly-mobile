import React, {useState, useMemo, useCallback, useRef, useEffect, memo} from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  FlatList,
  InteractionManager,
} from 'react-native';
import {CATALOG, catalogFor, getCatalogItem, OVERLAY_CATEGORIES} from '../../../components/overlays/catalog';
import OverlayBoundary from '../../../components/overlays/OverlayBoundary';
import ScoreboardPreview from '../../../components/ScoreboardPreview';
import {useTheme} from '../../../theme/ThemeContext';
import {Chip, ChipRow, TextField, PlusIcon, MinusIcon, CheckIcon} from '../../../components/ui';
import styles from './OverlayLibrarySheet.styles';
import FrostedPanel from '../../../components/ui/FrostedPanel';

// Only categories that actually hold something get a tab. Retiring the two
// hand-built tickers emptied the "Tickers" section outright (the web types its
// crawls as titles, so their replacements land under Titles), which left a tab
// that opened onto nothing. A category with no items is a dead end whatever
// caused it, so this is filtered rather than special-cased.
const TABS = [
  {id: 'all', label: 'All'},
  // Hidden items must not count — a category whose every overlay is retired
  // (hidden:true) would otherwise get a tab that opens onto an empty grid.
  ...OVERLAY_CATEGORIES.filter(c => CATALOG.some(o => !o.hidden && o.category === c.id)),
];

// Chunk a flat list into rows of `n` for a simple 2-column grid.
function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

// Renders the real overlay art with its DEFAULT content so each tile shows what
// the graphic looks like — not just its name. Mirrors CommonOverlayLayer's
// field→prop mapping so timed/cycling graphics still get a sensible static frame
// (a clock value / the first ticker line). Kept as a plain function component so
// it can sit behind the memoized tile (the SVG render is the expensive bit).
function OverlayPreview({item, sport, t}) {
  if (item.kind === 'scoreboard') {
    return <ScoreboardPreview scoreboardId={item.id} sport={sport} width={130} />;
  }

  // If the component throws (or there isn't one), show a label chip instead.
  const labelFallback = (
    <View>
      <Text style={[styles.previewLabel, {color: t.text}]} numberOfLines={2}>
        {item.name}
      </Text>
      <Text style={[styles.previewSub, {color: t.textSubtle}]}>
        {(item.behaviour || 'graphic').toUpperCase()}
      </Text>
    </View>
  );

  const Comp = item.component;
  if (!Comp) return labelFallback;

  const props = {
    width: item.full ? 150 : 172,
    animated: false,
    fullBleed: item.full,
  };
  for (const f of item.fields || []) props[f.key] = f.default;
  if (item.themes && item.themes.length) props.theme = item.themes[0];
  if (item.behaviour === 'timed') {
    const secs = Math.max(0, Number(props.countdownSeconds) || 0);
    props.time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  } else if (item.behaviour === 'cycling') {
    const first = String(props.messages || '')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)[0];
    if (first) props.message = first;
  }

  return (
    <OverlayBoundary fallback={labelFallback}>
      <Comp {...props} />
    </OverlayBoundary>
  );
}

// One catalog tile. Memoised so re-renders triggered by adding an overlay (which
// flips one tile's `added` flag) don't re-rasterise every other tile's SVG —
// `item`, `sport`, `t` and `onAdd` are all referentially stable, so only the
// tile whose `added` actually changed re-renders.
const OverlayTile = memo(function OverlayTile({item, added, removable, sport, t, onAdd, onRemove}) {
  // The tile is a TOGGLE: tap to add, tap again to remove. An added tile is
  // outlined in the accent colour so "already in your stack" still reads at a
  // glance, and the pill says Remove rather than Added — a pill that only
  // reports state gives no clue that tapping does anything.
  //
  // The exception is the LAST scoreboard: every sport stream is meant to keep
  // one (adding a board swaps rather than appends, and an empty stack seeds
  // one), so that tile stays on the old "Added" state rather than offering a
  // Remove that would leave the stream with no board.
  const canRemove = added && removable;
  const toggle = () => {
    if (!added) return onAdd(item.id);
    if (canRemove) return onRemove(item.id);
  };
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={
        added ? (canRemove ? `Remove ${item.name}` : `${item.name}, added`) : `Add ${item.name}`
      }
      accessibilityState={{selected: added, disabled: added && !canRemove}}
      // No press feedback on the last scoreboard: an opacity flash for a tap
      // that cannot do anything reads as the action having failed.
      disabled={added && !canRemove}
      style={[
        styles.tile,
        {backgroundColor: t.elevated, borderColor: added ? t.accent : t.hairline},
      ]}>
      <View style={[styles.preview, {backgroundColor: t.surfaceMuted}]}>
        <OverlayPreview item={item} sport={sport} t={t} />
      </View>
      <View style={[styles.tileFooter, {borderTopColor: t.hairline}]}>
        {/* Two lines, because several web names share a long prefix — the
            five "Title Fullscreen …" cards were indistinguishable on one
            line, all truncating to the same string. */}
        <Text style={[styles.tileName, {color: t.text}]} numberOfLines={2}>
          {item.name}
        </Text>
        <View
          style={[
            styles.addPill,
            {backgroundColor: added ? t.surfaceMuted : t.accent},
          ]}>
          {!added ? (
            <PlusIcon size={13} color={t.accentOn} strokeWidth={3} />
          ) : canRemove ? (
            <MinusIcon size={13} color={t.danger} strokeWidth={3} />
          ) : (
            <CheckIcon size={13} color={t.success} strokeWidth={3} />
          )}
          <Text
            style={[
              styles.addText,
              {color: !added ? t.accentOn : canRemove ? t.danger : t.textSubtle},
            ]}>
            {!added ? 'Add' : canRemove ? 'Remove' : 'Added'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

/**
 * Add-an-Overlay library — categorized, searchable grid over the unified
 * catalog (see docs/streams-redesign.md §5). A tile is a TOGGLE: tapping adds
 * that overlay via onAdd(catalogId), tapping an added one removes it via
 * onRemove(catalogId).
 *
 * The grid is a windowed FlatList: tiles render their real SVG art, which is
 * expensive, so rendering all ~40 at once stalled the modal open for several
 * seconds. Windowing renders only the few visible tiles up front.
 *
 * Props:
 *   visible, onClose
 *   sport       filters the catalog (null = all)
 *   onAdd       (catalogId) => void
 *   onRemove    (catalogId) => void — removes every instance of that item, so
 *               the tile's binary added/not-added state stays truthful
 *   addedIds    string[] of catalogIds already in the stack
 */
export default function OverlayLibrarySheet({
  visible,
  onClose,
  sport,
  onAdd,
  onRemove,
  addedIds = [],
}) {
  const {palette: t} = useTheme();
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');

  // The grid mounts only after the sheet's slide-in has finished. Tiles render
  // real overlay art — for the web-exported graphics that is a full SVG parse
  // per tile — and mounting even the first window of them DURING the open
  // animation stalls the JS thread: the sheet visibly hung mid-slide for a
  // couple of seconds, then everything was smooth. Deferring costs one frame
  // of skeleton and buys a 60fps open; the skeleton keeps the layout stable
  // so the swap doesn't jump.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!visible) {
      setReady(false);
      return undefined;
    }
    const task = InteractionManager.runAfterInteractions(() => setReady(true));
    return () => task.cancel();
  }, [visible]);

  const items = useMemo(() => {
    const base = catalogFor({sport, category});
    const q = query.trim().toLowerCase();
    return q ? base.filter(o => o.name.toLowerCase().includes(q)) : base;
  }, [sport, category, query]);

  // The list is header entries + row entries in one flat array (a FlatList,
  // not a SectionList, keeps the existing windowing setup untouched). On the
  // All tab — and in search, which spans every category — items group under
  // their category in OVERLAY_CATEGORIES order, so ~40 tiles read as a
  // browsable library instead of one undifferentiated wall. A single-category
  // tab needs no headers: the active chip already names the group.
  const listData = useMemo(() => {
    if (category !== 'all') {
      return chunk(items, 2).map(r => ({type: 'row', key: r[0].id, items: r}));
    }
    const out = [];
    const push = (id, label, group) => {
      if (!group.length) return;
      out.push({type: 'header', key: `h-${id}`, label, count: group.length});
      for (const r of chunk(group, 2)) out.push({type: 'row', key: r[0].id, items: r});
    };
    for (const cat of OVERLAY_CATEGORIES) {
      push(cat.id, cat.label, items.filter(o => o.category === cat.id));
    }
    // Anything whose category is not in the taxonomy (a retired id that came
    // back non-hidden, a typo in a new entry) still gets a section — grouping
    // must never silently drop a catalog item from the All tab.
    const known = new Set(OVERLAY_CATEGORIES.map(c => c.id));
    push('other', 'Other', items.filter(o => !known.has(o.category)));
    return out;
  }, [items, category]);
  const addedSet = useMemo(() => new Set(addedIds), [addedIds]);
  // A stream should never end up with no scoreboard, so the last remaining
  // board is not removable from here. Computed in the sheet because it is the
  // one place that knows both the stack and the catalog.
  const lastBoardId = useMemo(() => {
    const boards = [...new Set(addedIds)].filter(
      id => getCatalogItem(id)?.category === 'scoreboard',
    );
    return boards.length === 1 ? boards[0] : null;
  }, [addedIds]);

  // Stable onAdd so the memoized tiles never re-render just because the parent
  // passed a fresh inline arrow.
  const onAddRef = useRef(onAdd);
  onAddRef.current = onAdd;
  const handleAdd = useCallback(id => onAddRef.current(id), []);
  const onRemoveRef = useRef(onRemove);
  onRemoveRef.current = onRemove;
  const handleRemove = useCallback(id => onRemoveRef.current?.(id), []);

  const renderEntry = useCallback(
    ({item: entry}) => {
      if (entry.type === 'header') {
        return (
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionLabel, {color: t.textSubtle}]}>
              {entry.label}
            </Text>
            <Text style={[styles.sectionCount, {color: t.textFaint}]}>
              {entry.count}
            </Text>
          </View>
        );
      }
      return (
        <View style={styles.row}>
          {entry.items.map(it => (
            <OverlayTile
              key={it.id}
              item={it}
              added={addedSet.has(it.id)}
              removable={it.id !== lastBoardId}
              sport={sport}
              t={t}
              onAdd={handleAdd}
              onRemove={handleRemove}
            />
          ))}
          {entry.items.length === 1 ? <View style={styles.spacer} /> : null}
        </View>
      );
    },
    [addedSet, lastBoardId, sport, t, handleAdd, handleRemove],
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={[styles.backdrop, {backgroundColor: t.overlay}]}>
          <TouchableWithoutFeedback>
            <FrostedPanel style={styles.sheet}>
              <View style={[styles.grabber, {backgroundColor: t.borderStrong}]} />
              <View style={styles.header}>
                <Text style={[styles.title, {color: t.text}]}>Add an Overlay</Text>
                <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                  <Text style={[styles.doneText, {color: t.accent}]}>Done</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.controls}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tabs}>
                  <ChipRow>
                    {TABS.map(tab => (
                      <Chip
                        key={tab.id}
                        label={tab.label}
                        active={category === tab.id}
                        onPress={() => setCategory(tab.id)}
                      />
                    ))}
                  </ChipRow>
                </ScrollView>
                <TextField
                  placeholder="Search overlays"
                  value={query}
                  onChangeText={setQuery}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              {!ready ? (
                // Placeholder grid, plain Views only — nothing here costs an
                // SVG parse, so the slide-in animates at full rate.
                <View style={styles.gridContent}>
                  {[0, 1, 2].map(i => (
                    <View key={i} style={styles.row}>
                      <View style={[styles.skeletonTile, {backgroundColor: t.surfaceMuted}]} />
                      <View style={[styles.skeletonTile, {backgroundColor: t.surfaceMuted}]} />
                    </View>
                  ))}
                </View>
              ) : items.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={[styles.emptyText, {color: t.textSubtle}]}>
                    No overlays in this category yet.
                  </Text>
                </View>
              ) : (
                <FlatList
                  data={listData}
                  keyExtractor={entry => entry.key}
                  renderItem={renderEntry}
                  extraData={addedSet}
                  style={styles.list}
                  contentContainerStyle={styles.gridContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  // Small first window: each tile is an SVG parse, so the
                  // fewer mounted up front, the sooner first paint lands.
                  // Batches of 2 rows every 50ms fill the rest without ever
                  // blocking long enough to drop scroll frames.
                  initialNumToRender={3}
                  maxToRenderPerBatch={2}
                  updateCellsBatchingPeriod={50}
                  windowSize={5}
                  removeClippedSubviews
                />
              )}
            </FrostedPanel>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}
