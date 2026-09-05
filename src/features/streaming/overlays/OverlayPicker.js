import React, {memo, useCallback, useMemo, useRef, useState} from 'react';
import {View, Text, FlatList, ScrollView, TouchableOpacity} from 'react-native';
import {CATALOG, catalogFor, OVERLAY_CATEGORIES} from '../../../components/overlays/catalog';
import OverlayTile, {useListIdle} from './OverlayTile';
import styles from './OverlayPicker.styles';

/**
 * The Go Live overlays pane — the LIBRARY ITSELF, not a way to reach it.
 *
 * This pane used to be the layer editor (OverlayManager): a list of the layers
 * you had already chosen, an inspector for them, and an "Add overlay" button
 * that opened the library in a modal on top. That is the right shape for the
 * live screen, where a stack already exists and the job is adjusting it — but
 * it is the wrong first screen. Opening it before anything is chosen showed an
 * empty list and a button, so getting a scoreboard on air took: swipe, tap Add,
 * wait for the sheet, pick, tap Done. The graphics themselves — the thing being
 * chosen — were two taps behind a menu.
 *
 * So the pane IS the grid now. Every scoreboard and graphic is on it, tap adds,
 * tap again removes, and the layer editing that used to live here moved to
 * where it belongs: on the shot, in the placement editor (Preview), and on the
 * live screen for anything that has to change mid-broadcast.
 *
 * Colours are fixed viewfinder dark, like everything else on this screen — the
 * pane rides on a blurred camera feed, not on a themed surface.
 *
 * Props:
 *   sport      filters the catalog (a padel board cannot score badminton)
 *   addedIds   catalogIds already in the stack
 *   onAdd / onRemove   (catalogId) => void
 *   header     optional node rendered above the grid, inside the same scroll
 *   ready      false while the host pager is still moving: tiles paint chrome
 *              only, so the swipe onto this pane never pays an Image decode
 */

// Only categories that actually hold something get a chip (see the same rule in
// OverlayLibrarySheet — a category whose every overlay is retired would get a
// chip that opens onto an empty grid).
const TABS = [
  {id: 'all', label: 'All'},
  ...OVERLAY_CATEGORIES.filter(c => CATALOG.some(o => !o.hidden && o.category === c.id)),
];

// The tile's colours on the viewfinder's dark. Module scope, so the memoised
// tiles never re-render for a new object identity.
const TILE_COLORS = {
  surface: 'rgba(255,255,255,0.07)',
  border: 'rgba(255,255,255,0.12)',
  borderActive: '#4DABF7',
  // Opaque-ish, because the art behind it is being judged: a transparent tile
  // would show the camera through a scoreboard and misrepresent its contrast.
  previewBg: 'rgba(12,16,22,0.72)',
  text: '#F5F8FB',
  textSubtle: '#8A97A5',
  addBg: '#1C7ED6',
  addOn: '#FFFFFF',
  removeBg: 'rgba(255,255,255,0.10)',
  danger: '#E5484D',
  success: '#3FB950',
};

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

function OverlayPicker({sport, addedIds = [], onAdd, onRemove, header, ready = true}) {
  const [category, setCategory] = useState('all');
  const {idle, onScrollBeginDrag, onMomentumScrollEnd, onScrollEndDrag} = useListIdle();

  const items = useMemo(() => catalogFor({sport, category}), [sport, category]);

  // Header rows + tile rows in one flat array, so the whole pane is a single
  // windowed list (a FlatList inside a ScrollView renders every row and gives
  // up the windowing that keeps ~43 SVG parses off the first frame).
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
    const known = new Set(OVERLAY_CATEGORIES.map(c => c.id));
    push('other', 'Other', items.filter(o => !known.has(o.category)));
    return out;
  }, [items, category]);

  const addedSet = useMemo(() => new Set(addedIds), [addedIds]);

  // NO LAST-BOARD PROTECTION HERE, unlike the library sheet. That rule — the
  // last remaining scoreboard cannot be removed — protects a stack that is
  // MEANT to always carry a board, which is true of a saved template and not
  // true of this pane: Go Live starts with an empty stack and a broadcast may
  // legitimately go out with no graphics at all. Keeping the rule made the
  // FIRST board an operator added permanently stuck, which is the opposite of
  // what a tap-to-add/tap-to-remove grid promises — and it let them reach zero
  // boards by never adding one while forbidding the same state by undoing it.
  //
  // Stable handlers so the memoised tiles do not all re-render when one is
  // added — the whole point of memoising them is that adding an overlay costs
  // one tile's re-render, not forty SVG re-parses.
  const addRef = useRef(onAdd);
  addRef.current = onAdd;
  const removeRef = useRef(onRemove);
  removeRef.current = onRemove;
  const handleAdd = useCallback(id => addRef.current?.(id), []);
  const handleRemove = useCallback(id => removeRef.current?.(id), []);

  const renderEntry = useCallback(
    ({item: entry}) => {
      if (entry.type === 'header') {
        return (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionLabel}>{entry.label}</Text>
            <Text style={styles.sectionCount}>{entry.count}</Text>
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
              removable
              sport={sport}
              colors={TILE_COLORS}
              artEnabled={idle && ready}
              onAdd={handleAdd}
              onRemove={handleRemove}
            />
          ))}
          {entry.items.length === 1 ? <View style={styles.spacer} /> : null}
        </View>
      );
    },
    [addedSet, sport, idle, ready, handleAdd, handleRemove],
  );

  const listHeader = useMemo(() => (
    <View style={styles.head}>
      {header}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}>
        {TABS.map(tab => {
          const on = category === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              activeOpacity={0.8}
              onPress={() => setCategory(tab.id)}
              accessibilityRole="button"
              accessibilityState={{selected: on}}
              style={[styles.tab, on && styles.tabOn]}>
              <Text style={[styles.tabText, on && styles.tabTextOn]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  ), [header, category]);

  return (
    <FlatList
      data={listData}
      keyExtractor={entry => entry.key}
      renderItem={renderEntry}
      extraData={`${idle && ready}:${[...addedSet].join(',')}`}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={
        <Text style={styles.empty}>No overlays for this sport in that category yet.</Text>
      }
      style={styles.list}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      onScrollBeginDrag={onScrollBeginDrag}
      onScrollEndDrag={onScrollEndDrag}
      onMomentumScrollEnd={onMomentumScrollEnd}
      // Chrome-only first window: art mounts after the list is idle. Keep the
      // window size stable — shrinking it on a fling unmounts tiles that had
      // already parsed, so scrolling back paid the cost again.
      initialNumToRender={4}
      maxToRenderPerBatch={2}
      updateCellsBatchingPeriod={50}
      windowSize={5}
      removeClippedSubviews
    />
  );
}

export default memo(OverlayPicker);
