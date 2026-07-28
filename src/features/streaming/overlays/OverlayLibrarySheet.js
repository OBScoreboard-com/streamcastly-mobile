import React, {useState, useMemo, useCallback, useRef, memo} from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  FlatList,
} from 'react-native';
import {catalogFor, OVERLAY_CATEGORIES} from '../../../components/overlays/catalog';
import OverlayBoundary from '../../../components/overlays/OverlayBoundary';
import ScoreboardPreview from '../../../components/ScoreboardPreview';
import {useTheme} from '../../../theme/ThemeContext';
import {Chip, ChipRow, TextField, PlusIcon, CheckIcon} from '../../../components/ui';
import styles from './OverlayLibrarySheet.styles';

const TABS = [{id: 'all', label: 'All'}, ...OVERLAY_CATEGORIES];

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
const OverlayTile = memo(function OverlayTile({item, added, sport, t, onAdd}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onAdd(item.id)}
      style={[styles.tile, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
      <View style={[styles.preview, {backgroundColor: t.surfaceMuted}]}>
        <OverlayPreview item={item} sport={sport} t={t} />
      </View>
      <View style={[styles.tileFooter, {borderTopColor: t.hairline}]}>
        <Text style={[styles.tileName, {color: t.text}]} numberOfLines={1}>
          {item.name}
        </Text>
        <View
          style={[
            styles.addPill,
            {backgroundColor: added ? t.surfaceMuted : t.accent},
          ]}>
          {added ? (
            <CheckIcon size={13} color={t.success} strokeWidth={3} />
          ) : (
            <PlusIcon size={13} color={t.accentOn} strokeWidth={3} />
          )}
          <Text
            style={[styles.addText, {color: added ? t.textSubtle : t.accentOn}]}>
            {added ? 'Added' : 'Add'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

/**
 * Add-an-Overlay library — categorized, searchable grid over the unified
 * catalog (see docs/streams-redesign.md §5). Tapping a tile adds that overlay
 * to the current stack via onAdd(catalogId).
 *
 * The grid is a windowed FlatList: tiles render their real SVG art, which is
 * expensive, so rendering all ~40 at once stalled the modal open for several
 * seconds. Windowing renders only the few visible tiles up front.
 *
 * Props:
 *   visible, onClose
 *   sport       filters the catalog (null = all)
 *   onAdd       (catalogId) => void
 *   addedIds    string[] of catalogIds already in the stack (shows a check)
 */
export default function OverlayLibrarySheet({
  visible,
  onClose,
  sport,
  onAdd,
  addedIds = [],
}) {
  const {palette: t} = useTheme();
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const base = catalogFor({sport, category});
    const q = query.trim().toLowerCase();
    return q ? base.filter(o => o.name.toLowerCase().includes(q)) : base;
  }, [sport, category, query]);

  const rows = useMemo(() => chunk(items, 2), [items]);
  const addedSet = useMemo(() => new Set(addedIds), [addedIds]);

  // Stable onAdd so the memoized tiles never re-render just because the parent
  // passed a fresh inline arrow.
  const onAddRef = useRef(onAdd);
  onAddRef.current = onAdd;
  const handleAdd = useCallback(id => onAddRef.current(id), []);

  const renderRow = useCallback(
    ({item: row}) => (
      <View style={styles.row}>
        {row.map(it => (
          <OverlayTile
            key={it.id}
            item={it}
            added={addedSet.has(it.id)}
            sport={sport}
            t={t}
            onAdd={handleAdd}
          />
        ))}
        {row.length === 1 ? <View style={styles.spacer} /> : null}
      </View>
    ),
    [addedSet, sport, t, handleAdd],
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
            <View style={[styles.sheet, {backgroundColor: t.bg}]}>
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

              {items.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={[styles.emptyText, {color: t.textSubtle}]}>
                    No overlays in this category yet.
                  </Text>
                </View>
              ) : (
                <FlatList
                  data={rows}
                  keyExtractor={row => row[0].id}
                  renderItem={renderRow}
                  extraData={addedSet}
                  style={styles.list}
                  contentContainerStyle={styles.gridContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  initialNumToRender={4}
                  maxToRenderPerBatch={4}
                  windowSize={5}
                  removeClippedSubviews
                />
              )}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}
