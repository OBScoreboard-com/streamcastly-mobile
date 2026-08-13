import React, {useState, useEffect, useCallback, useMemo} from 'react';
import {
  View,
  Text,
  Modal,
  FlatList,
  Dimensions,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ActivityIndicator,
} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {useTheme} from '../../theme/ThemeContext';
import {
  Chip,
  ChipRow,
  Button,
  EmptyState,
  CheckIcon,
  UploadIcon,
  dialog,
} from '../../components/ui';
import MediaThumb from './MediaThumb';
import {listMedia, createMedia, padGrid, MEDIA_CATEGORIES} from './data';
import styles from './MediaPickerSheet.styles';
import FrostedPanel from '../../components/ui/FrostedPanel';

const COLS = 3;
const LIST_MAX_HEIGHT = Math.round(Dimensions.get('window').height * 0.6);

/**
 * Reusable Media picker. Pick an existing asset from the library or upload a new
 * one (which also lands in the library). Returns the chosen item via onSelect.
 *
 * Props:
 *   visible, onClose
 *   category    lock to one category ('crest'|'sponsor'|'player'); omit to show tabs
 *   selectedUrl currently-selected url (string), or array of urls in multiple mode
 *   onSelect    (mediaItem) => void   item has {url, category, name, ...}
 *   multiple    keep the sheet open after each pick (user closes via Done) and
 *               show a check on every already-selected item — for multi-add
 *               fields like sponsor logos
 *   title       header label (defaults per category)
 */
export default function MediaPickerSheet({
  visible,
  onClose,
  category,
  selectedUrl,
  onSelect,
  multiple = false,
  title,
}) {
  const {palette: t} = useTheme();
  const [cat, setCat] = useState(category || 'crest');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const activeCat = category || cat;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listMedia(activeCat));
    } catch (e) {
      dialog.alert('Could not load media', e?.message || 'Try again.');
    } finally {
      setLoading(false);
    }
  }, [activeCat]);

  useEffect(() => {
    if (visible) load();
  }, [visible, load]);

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
      const item = await createMedia({
        category: activeCat,
        name: asset.fileName,
        base64: asset.base64,
        uri: asset.uri,
        type: asset.type,
      });
      setItems(prev => [item, ...prev]);
      onSelect?.(item);
      if (!multiple) onClose?.();
    } catch (e) {
      dialog.alert('Upload failed', e?.message || 'Try a different image.');
    } finally {
      setUploading(false);
    }
  }, [activeCat, onSelect, onClose, multiple]);

  const isSelected = useCallback(
    url => (Array.isArray(selectedUrl) ? selectedUrl.includes(url) : selectedUrl === url),
    [selectedUrl],
  );

  const headerTitle = useMemo(() => {
    if (title) return title;
    const meta = MEDIA_CATEGORIES.find(c => c.id === activeCat);
    return `Choose ${meta ? meta.singular : 'Media'}`;
  }, [title, activeCat]);

  const gridData = useMemo(() => padGrid(items, COLS), [items]);

  const renderItem = useCallback(
    ({item}) => {
      if (item.spacer) return <View style={styles.tileSpacer} />;
      const sel = isSelected(item.url);
      return (
        <TouchableOpacity
          activeOpacity={0.85}
          style={[styles.tile, {backgroundColor: t.surfaceMuted, borderColor: sel ? t.accent : t.hairline}]}
          onPress={() => {
            onSelect?.(item);
            if (!multiple) onClose?.();
          }}>
          <MediaThumb url={item.url} width={220} style={styles.thumb} />
          {sel ? (
            <View style={[styles.checkBadge, {backgroundColor: t.accent}]}>
              <CheckIcon size={13} color={t.accentOn} strokeWidth={3} />
            </View>
          ) : null}
          <Text style={[styles.name, {color: t.textMuted}]} numberOfLines={1}>
            {item.name}
          </Text>
        </TouchableOpacity>
      );
    },
    [t, isSelected, onSelect, onClose, multiple],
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
                <Text style={[styles.title, {color: t.text}]}>{headerTitle}</Text>
                <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                  <Text style={[styles.done, {color: t.accent}]}>Done</Text>
                </TouchableOpacity>
              </View>

              {!category ? (
                <View style={styles.tabs}>
                  <ChipRow>
                    {MEDIA_CATEGORIES.map(c => (
                      <Chip key={c.id} label={c.label} active={cat === c.id} onPress={() => setCat(c.id)} />
                    ))}
                  </ChipRow>
                </View>
              ) : null}

              <Button
                variant="secondary"
                size="md"
                loading={uploading}
                onPress={handleUpload}
                style={styles.uploadBtn}>
                <View style={styles.uploadInner}>
                  {!uploading ? <UploadIcon size={16} color={t.text} /> : null}
                  <Text style={[styles.uploadLabel, {color: t.text}]}>
                    {uploading ? 'Uploading…' : 'Upload new'}
                  </Text>
                </View>
              </Button>

              {loading ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={t.accent} />
                </View>
              ) : (
                <FlatList
                  data={gridData}
                  keyExtractor={m => m.id}
                  renderItem={renderItem}
                  numColumns={COLS}
                  columnWrapperStyle={styles.column}
                  contentContainerStyle={styles.gridContent}
                  style={[styles.list, {maxHeight: LIST_MAX_HEIGHT}]}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  initialNumToRender={12}
                  maxToRenderPerBatch={12}
                  windowSize={5}
                  removeClippedSubviews
                  ListEmptyComponent={
                    <EmptyState
                      title="Nothing here yet"
                      subtitle="Upload an image — it'll be saved to your Media Library and ready to reuse."
                    />
                  }
                />
              )}
            </FrostedPanel>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}
