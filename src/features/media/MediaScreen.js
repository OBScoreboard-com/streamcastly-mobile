import React, {useState, useEffect, useCallback, useMemo} from 'react';
import {View, Text, FlatList, ScrollView, TouchableOpacity, ActivityIndicator} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  Chip,
  ChipRow,
  TextField,
  EmptyState,
  ImageIcon,
  UploadIcon,
  TrashIcon,
  dialog,
} from '../../components/ui';
import MediaThumb from './MediaThumb';
import {
  listMedia,
  subscribeMedia,
  createMedia,
  deleteMedia,
  mediaUsage,
  formatBytes,
  padGrid,
  MEDIA_CATEGORIES,
} from './data';
import styles from './MediaScreen.styles';

const TABS = [{id: 'all', label: 'All'}, ...MEDIA_CATEGORIES];
const COLS = 2;

// Centralized Media Library — every crest, sponsor image and player photo the
// user uploads, reusable across scoreboards, overlays and teams (via
// MediaPickerSheet). Mirrors the web library: stats, upload, filter, grid.
// One FlatList (header as ListHeaderComponent) so the grid is windowed.
export default function MediaScreen() {
  const {palette: t} = useTheme();
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState('all');
  const [uploadCat, setUploadCat] = useState('crest');
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);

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

  const usage = useMemo(() => mediaUsage(items), [items]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter(m => tab === 'all' || m.category === tab)
      .filter(m => !q || m.name.toLowerCase().includes(q));
  }, [items, tab, query]);

  // Pad to whole rows so a partial last row keeps uniform tile widths.
  const gridData = useMemo(() => (loaded ? padGrid(visible, COLS) : []), [visible, loaded]);

  const handleUpload = useCallback(async () => {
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
      const item = await createMedia({category: uploadCat, name: asset.fileName, base64: asset.base64, uri: asset.uri, type: asset.type});
      setItems(prev => [item, ...prev]);
    } catch (e) {
      dialog.alert('Upload failed', e?.message || 'Try a different image.');
    } finally {
      setUploading(false);
    }
  }, [uploadCat]);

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
          <View style={[styles.badge, {backgroundColor: t.surfaceMuted}]}>
            <Text style={[styles.badgeText, {color: t.textMuted}]}>{catMeta(item.category)?.singular || item.category}</Text>
          </View>
          <View style={[styles.thumbWrap, {backgroundColor: t.surfaceMuted}]}>
            <MediaThumb url={item.url} width={300} style={styles.thumb} />
          </View>
          <View style={styles.tileFooter}>
            <View style={styles.tileMeta}>
              <Text style={[styles.tileName, {color: t.text}]} numberOfLines={1}>{item.name}</Text>
              <Text style={[styles.tileSize, {color: t.textSubtle}]}>{formatBytes(item.sizeBytes)}</Text>
            </View>
            <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)} accessibilityLabel="Delete">
              <TrashIcon size={16} color={t.danger} />
            </TouchableOpacity>
          </View>
        </View>
      );
    },
    [t, handleDelete],
  );

  const header = (
    <View style={styles.header}>
      <Text style={[styles.intro, {color: t.textMuted}]}>
        Crests, sponsor images and player photos uploaded across your account. Upload once, then
        reuse them on scoreboards, overlays and teams.
      </Text>

      {/* Upload zone */}
      <Card style={styles.uploadCard}>
        <View style={[styles.uploadIconWrap, {backgroundColor: t.surfaceMuted}]}>
          <UploadIcon size={22} color={t.accent} />
        </View>
        <Text style={[styles.uploadTitle, {color: t.text}]}>Add to your library</Text>
        <Text style={[styles.uploadSub, {color: t.textSubtle}]}>PNG · JPG · WEBP · SVG, up to ~2 MB.</Text>
        <Text style={[styles.uploadAsLabel, {color: t.textSubtle}]}>UPLOAD AS</Text>
        <ChipRow>
          {MEDIA_CATEGORIES.map(c => (
            <Chip key={c.id} label={c.singular} active={uploadCat === c.id} onPress={() => setUploadCat(c.id)} />
          ))}
        </ChipRow>
        <TouchableOpacity
          style={[styles.uploadBtn, {backgroundColor: t.accent}]}
          onPress={handleUpload}
          disabled={uploading}
          activeOpacity={0.85}>
          {uploading ? (
            <ActivityIndicator color={t.accentOn} />
          ) : (
            <>
              <UploadIcon size={16} color={t.accentOn} />
              <Text style={[styles.uploadBtnText, {color: t.accentOn}]}>Choose file</Text>
            </>
          )}
        </TouchableOpacity>
      </Card>

      {/* Usage stats */}
      <View style={styles.statsRow}>
        <StatPill t={t} label={`${usage.total.count} item${usage.total.count === 1 ? '' : 's'}`} sub={formatBytes(usage.total.bytes)} />
        {MEDIA_CATEGORIES.map(c => (
          <StatPill key={c.id} t={t} label={`${usage[c.id].count} ${c.label.toLowerCase()}`} sub={formatBytes(usage[c.id].bytes)} />
        ))}
      </View>

      {/* Filter + search */}
      <View style={styles.tabsRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <ChipRow>
            {TABS.map(tb => {
              const n = tb.id === 'all' ? usage.total.count : usage[tb.id]?.count ?? 0;
              return <Chip key={tb.id} label={`${tb.label} ${n}`} active={tab === tb.id} onPress={() => setTab(tb.id)} />;
            })}
          </ChipRow>
        </ScrollView>
      </View>
      <TextField placeholder="Search by name" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} />
    </View>
  );

  const empty = !loaded ? (
    <View style={styles.loading}><ActivityIndicator color={t.accent} /></View>
  ) : (
    <EmptyState
      icon={<ImageIcon size={26} color={t.accent} />}
      title={items.length === 0 ? 'Your library is empty' : 'Nothing matches'}
      subtitle={items.length === 0 ? 'Upload a crest, sponsor or player photo to get started.' : 'Try a different filter or search.'}
    />
  );

  return (
    <Screen backdrop padded tabBar>
      <ScreenHeader align="left" title="Media Library" />
      <FlatList
        data={gridData}
        keyExtractor={m => m.id}
        renderItem={renderItem}
        numColumns={COLS}
        columnWrapperStyle={styles.column}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
      />
    </Screen>
  );
}

function StatPill({t, label, sub}) {
  return (
    <View style={[styles.statPill, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
      <Text style={[styles.statLabel, {color: t.text}]} numberOfLines={1}>{label}</Text>
      <Text style={[styles.statSub, {color: t.textSubtle}]}>{sub}</Text>
    </View>
  );
}
