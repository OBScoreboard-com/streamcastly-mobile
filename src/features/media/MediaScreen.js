import React, {useState, useEffect, useCallback, useMemo} from 'react';
import {View, Text, FlatList, ScrollView, TouchableOpacity, ActivityIndicator} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Button,
  Chip,
  ChipRow,
  TextField,
  EmptyState,
  OptionPickerSheet,
  ImageIcon,
  TrashIcon,
  dialog,
} from '../../components/ui';
import MediaThumb from './MediaThumb';
import {
  listMedia,
  subscribeMedia,
  createMedia,
  deleteMedia,
  formatBytes,
  padGrid,
  MEDIA_CATEGORIES,
} from './data';
import styles from './MediaScreen.styles';

const TABS = [{id: 'all', label: 'All'}, ...MEDIA_CATEGORIES];
const COLS = 2;

// One-line hint per category in the "Upload as" sheet, so images land in the
// right bucket (the old inline chip row was easy to overlook).
const CATEGORY_HINTS = {
  crest: 'Team logos on scoreboards and lower thirds',
  sponsor: 'Logos for sponsor strips and banners',
  flag: 'Flags shown beside player names',
  player: 'Headshots for player cards',
};

// Centralized Media Library — every crest, sponsor image and player photo the
// user uploads, reusable across scoreboards, overlays and teams (via
// MediaPickerSheet). Content-first: search + filter + grid; upload lives in
// the header and asks for the category in a focused sheet.
// One FlatList (header as ListHeaderComponent) so the grid is windowed.
export default function MediaScreen({navigation}) {
  // Room at the end of the list so the last row clears the floating tab bar.
  // PUSHED, not tabbed: there is no floating pill under this screen any more,
  // so the list only owes the safe area. Reserving the bar's footprint here
  // left a dead band the height of a tab bar below the last row.
  const bottomSpace = Math.max(useSafeAreaInsets().bottom, 16) + 12;
  const {palette: t} = useTheme();
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadSheetOpen, setUploadSheetOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Explicit first load so the loading state always resolves and any error
    // (e.g. migration 0008 not run yet) surfaces instead of spinning forever —
    // subscribeMedia's realtime refresh swallows errors by design.
    (async () => {
      try {
        const list = await listMedia();
        if (!cancelled) setItems(list);
      } catch (e) {
        if (!cancelled) {
          dialog.alert(
            'Could not load media',
            e?.message || 'Run migration 0008 in the Supabase SQL editor, then try again.',
          );
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    const unsub = subscribeMedia(list => {
      if (cancelled) return;
      setItems(list);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter(m => tab === 'all' || m.category === tab)
      .filter(m => !q || m.name.toLowerCase().includes(q));
  }, [items, tab, query]);

  // Pad to whole rows so a partial last row keeps uniform tile widths.
  const gridData = useMemo(() => (loaded ? padGrid(visible, COLS) : []), [visible, loaded]);

  const handleUpload = useCallback(async category => {
    let res;
    try {
      res = await launchImageLibrary({mediaType: 'photo', selectionLimit: 1, includeBase64: true});
    } catch (e) {
      dialog.alert('Picker error', e?.message || 'Could not open the library.');
      return;
    }
    if (res?.didCancel) return;
    const asset = res?.assets?.[0];
    if (!asset) return;
    setUploading(true);
    try {
      // Prepend immediately so the new item shows without waiting on realtime;
      // a realtime refresh (full list) reconciles afterward with no dupes.
      const item = await createMedia({category, name: asset.fileName, base64: asset.base64, uri: asset.uri, type: asset.type});
      setItems(prev => [item, ...prev]);
    } catch (e) {
      dialog.alert('Upload failed', e?.message || 'Try a different image.');
    } finally {
      setUploading(false);
    }
  }, []);

  // Upload = pick a category (sheet), then the image. The picked category
  // defaults to the active filter tab — if you're looking at Flags, you're
  // most likely uploading a flag.
  const handlePickUploadCategory = useCallback(
    category => {
      setUploadSheetOpen(false);
      // Let the sheet finish dismissing before presenting the native photo
      // picker — iOS won't present over a modal that's still animating out.
      setTimeout(() => handleUpload(category), 420);
    },
    [handleUpload],
  );

  const handleDelete = useCallback(item => {
    dialog.alert('Delete media?', `Remove “${item.name}” from your library? This can't be undone.`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteMedia(item);
            setItems(prev => prev.filter(m => m.id !== item.id));
          } catch (e) {
            dialog.alert('Delete failed', e?.message || 'Try again.');
          }
        },
      },
    ]);
  }, []);

  const catMeta = id => MEDIA_CATEGORIES.find(c => c.id === id);

  const renderItem = useCallback(
    ({item}) => {
      if (item.spacer) return <View style={styles.tileSpacer} />;
      return (
        <View style={[styles.tile, {backgroundColor: t.elevated, borderColor: t.hairline}]}>
          <View style={[styles.thumbWrap, {backgroundColor: t.surfaceMuted}]}>
            <MediaThumb url={item.url} width={300} style={styles.thumb} />
            {/* Category tag only on the mixed "All" view — inside a filtered
                tab every tile is that category, so the tag is just noise. */}
            {tab === 'all' ? (
              <View style={[styles.badge, {backgroundColor: t.surface, borderColor: t.hairline}]}>
                <Text style={[styles.badgeText, {color: t.textMuted}]}>
                  {catMeta(item.category)?.singular || item.category}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.tileFooter}>
            <View style={styles.tileMeta}>
              <Text style={[styles.tileName, {color: t.text}]} numberOfLines={1}>{item.name}</Text>
              <Text style={[styles.tileSize, {color: t.textSubtle}]}>{formatBytes(item.sizeBytes)}</Text>
            </View>
            <TouchableOpacity
              style={styles.deleteBtn}
              onPress={() => handleDelete(item)}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
              accessibilityLabel="Delete">
              <TrashIcon size={15} color={t.textSubtle} />
            </TouchableOpacity>
          </View>
        </View>
      );
    },
    [t, handleDelete, tab],
  );

  // Bytes for what's on screen, so the meta line tracks the active filter.
  const visibleBytes = useMemo(
    () => visible.reduce((sum, m) => sum + (m.sizeBytes || 0), 0),
    [visible],
  );

  const header = (
    <View style={styles.header}>
      <TextField
        placeholder="Search your library"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <ChipRow>
          {TABS.map(tb => (
            <Chip key={tb.id} label={tb.label} active={tab === tb.id} onPress={() => setTab(tb.id)} />
          ))}
        </ChipRow>
      </ScrollView>

      {/* One quiet meta line instead of a wall of stat pills — reflects the
          active filter/search so it doubles as a result count. */}
      {loaded && visible.length > 0 ? (
        <Text style={[styles.metaLine, {color: t.textSubtle}]}>
          {visible.length} {visible.length === 1 ? 'item' : 'items'} · {formatBytes(visibleBytes)}
        </Text>
      ) : null}
    </View>
  );

  const empty = !loaded ? (
    <View style={styles.loading}><ActivityIndicator color={t.accent} /></View>
  ) : (
    <EmptyState
      icon={<ImageIcon size={26} color={t.accent} />}
      title={items.length === 0 ? 'Your library is empty' : 'Nothing matches'}
      subtitle={
        items.length === 0
          ? 'Crests, sponsor logos, flags and player photos — upload once, reuse everywhere.'
          : 'Try a different filter or search.'
      }>
      {items.length === 0 ? (
        <Button
          size="sm"
          label="Upload an image"
          loading={uploading}
          onPress={() => setUploadSheetOpen(true)}
        />
      ) : null}
    </EmptyState>
  );

  return (
    <Screen backdrop padded>
      <ScreenHeader
        align="left"
        onBack={() => navigation.goBack()}
        title="Media Library"
        right={
          <Button
            size="sm"
            label="Upload"
            loading={uploading}
            onPress={() => setUploadSheetOpen(true)}
          />
        }
      />
      <FlatList
        data={gridData}
        keyExtractor={m => m.id}
        renderItem={renderItem}
        numColumns={COLS}
        columnWrapperStyle={styles.column}
        contentContainerStyle={[styles.listContent, {paddingBottom: bottomSpace}]}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
      />

      {/* "Upload as" — category first, then the photo picker. */}
      <OptionPickerSheet
        visible={uploadSheetOpen}
        title="Upload as"
        options={MEDIA_CATEGORIES.map(c => ({
          label: c.singular,
          value: c.id,
          sublabel: CATEGORY_HINTS[c.id],
        }))}
        selectedValue={tab !== 'all' ? tab : null}
        onSelect={handlePickUploadCategory}
        onClose={() => setUploadSheetOpen(false)}
      />
    </Screen>
  );
}
