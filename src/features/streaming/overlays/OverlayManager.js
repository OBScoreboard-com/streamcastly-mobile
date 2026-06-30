import React, {useState, useMemo, useCallback, useEffect} from 'react';
import {View, Text, Image, TouchableOpacity} from 'react-native';
import {getCatalogItem} from '../../../components/overlays/catalog';
import OverlayStackCanvas from './OverlayStackCanvas';
import {OVERLAY_POSITIONS} from '../overlayPosition';
import MediaPickerSheet from '../../media/MediaPickerSheet';
import {useTheme} from '../../../theme/ThemeContext';
import {
  SectionLabel,
  TextField,
  Chip,
  ChipRow,
  Button,
  EyeIcon,
  EyeOffIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  GripIcon,
  EditIcon,
  TrashIcon,
} from '../../../components/ui';
import styles from './OverlayManager.styles';

const CATEGORY_LABEL = {
  scoreboard: 'Scoreboard',
  lowerThird: 'Lower Third',
  sponsor: 'Sponsor',
  title: 'Title',
};

const POSITION_LABEL = {
  'top-left': 'Top L',
  'top-center': 'Top C',
  'top-right': 'Top R',
  'bottom-left': 'Bot L',
  'bottom-center': 'Bot C',
  'bottom-right': 'Bot R',
};

// Human-readable place name for the read-only position line shown on
// non-scoreboard overlays (which sit at a fixed spot, not a 6-anchor grid).
// Covers the scoreboard anchors plus the common/web anchors (center/top/bottom).
const FIXED_PLACE_LABEL = {
  'top-left': 'Top Left',
  'top-center': 'Top Center',
  'top-right': 'Top Right',
  'bottom-left': 'Bottom Left',
  'bottom-center': 'Bottom Center',
  'bottom-right': 'Bottom Right',
  center: 'Center',
  top: 'Top',
  bottom: 'Bottom',
};

/**
 * Reusable overlay-stack editor (layer list + inspector), driven by a
 * useOverlayStack store. Used in two contexts (see docs/streams-redesign.md §6):
 *   - pre-stream (Stream Detail hub): staged=false, no TAKE
 *   - live (StreamScreen): staged=true, edits stage in preview, TAKE commits
 *
 * Layer order is z-order with index 0 = front (top of this list = on top).
 *
 * Props:
 *   overlay         the useOverlayStack(...) return value
 *   sport           current sport (for catalog metadata)
 *   onAddPress      open the Overlay Library to add a layer
 *   previewContext  optional render context (board/score/tick) — when provided,
 *                   a composited PREVIEW of the editable stack is shown on top so
 *                   the operator sees what TAKE will push before committing.
 *   previewWidth    width of that preview canvas
 */
export default function OverlayManager({
  overlay,
  sport,
  onAddPress,
  previewContext = null,
  previewWidth = 260,
}) {
  const {palette: t} = useTheme();
  const {
    stack,
    staged,
    dirty,
    removeOverlay,
    updateFields,
    toggleVisible,
    setTheme,
    setPosition,
    reorder,
    take,
    revert,
  } = overlay;

  const [selectedId, setSelectedId] = useState(null);
  // Image field whose Media picker is open: {key, category} | null.
  const [imageField, setImageField] = useState(null);

  // Keep the selection valid as the stack changes.
  useEffect(() => {
    if (selectedId && !stack.some(o => o.instanceId === selectedId)) {
      setSelectedId(null);
    }
  }, [stack, selectedId]);

  const selected = useMemo(
    () => stack.find(o => o.instanceId === selectedId) || null,
    [stack, selectedId],
  );
  const selectedItem = selected ? getCatalogItem(selected.catalogId) : null;
  // Only scoreboards are freely placeable on the 6 broadcast anchors; lower
  // thirds, sponsors, titles and matchup cards live at the fixed spot shown in
  // their preview, so they get text controls instead of a position grid.
  const isScoreboard = selectedItem?.category === 'scoreboard';

  const onSelect = useCallback(
    id => setSelectedId(prev => (prev === id ? null : id)),
    [],
  );

  return (
    <View>
      {previewContext ? (
        <View style={styles.previewWrap}>
          <Text style={[styles.previewLabel, {color: t.textSubtle}]}>
            {staged ? 'PREVIEW' : 'PREVIEW'}
          </Text>
          <View style={styles.previewStage}>
            <OverlayStackCanvas
              stack={stack}
              context={previewContext}
              width={previewWidth}
              animated={false}
            />
          </View>
        </View>
      ) : null}

      {staged ? (
        <View
          style={[
            styles.pgmBar,
            {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
          ]}>
          <View style={styles.pgmBadges}>
            <Text
              style={[styles.badge, {backgroundColor: t.danger, color: t.accentOn}]}>
              ON AIR
            </Text>
            {dirty ? (
              <Text
                style={[styles.badge, {backgroundColor: t.accent, color: t.accentOn}]}>
                PREVIEW EDITED
              </Text>
            ) : (
              <Text style={[styles.badge, {color: t.textSubtle}]}>IN SYNC</Text>
            )}
          </View>
          <View style={styles.pgmActions}>
            {dirty ? (
              <Button variant="ghost" size="sm" label="Revert" onPress={revert} />
            ) : null}
            <Button
              variant="primary"
              size="sm"
              label="TAKE"
              onPress={take}
              disabled={!dirty}
              style={styles.takeBtn}
            />
          </View>
        </View>
      ) : null}

      <View style={styles.header}>
        <Text style={[styles.headerTitle, {color: t.textSubtle}]}>LAYERS</Text>
        <Button variant="secondary" size="sm" label="+ Add" onPress={onAddPress} />
      </View>

      {stack.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyText, {color: t.textSubtle}]}>
            No overlays yet. Tap “+ Add” to choose a scoreboard or graphic.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {stack.map((inst, i) => {
            const item = getCatalogItem(inst.catalogId);
            const isSel = inst.instanceId === selectedId;
            return (
              <View
                key={inst.instanceId}
                style={[
                  styles.layerRow,
                  {
                    backgroundColor: t.elevated,
                    borderColor: isSel ? t.accent : t.hairline,
                  },
                ]}>
                <GripIcon size={16} color={t.textFaint} style={styles.grip} />

                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => toggleVisible(inst.instanceId)}
                  accessibilityLabel={inst.visible ? 'Hide layer' : 'Show layer'}>
                  {inst.visible ? (
                    <EyeIcon size={18} color={t.text} />
                  ) : (
                    <EyeOffIcon size={18} color={t.textFaint} />
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.flex1}
                  activeOpacity={0.7}
                  onPress={() => onSelect(inst.instanceId)}>
                  <Text
                    style={[
                      styles.layerName,
                      {color: t.text},
                      !inst.visible && styles.layerNameOff,
                    ]}
                    numberOfLines={1}>
                    {item?.name || inst.catalogId}
                  </Text>
                  <Text style={[styles.layerCat, {color: t.textSubtle}]}>
                    {CATEGORY_LABEL[inst.category] || inst.category}
                  </Text>
                </TouchableOpacity>

                <View style={styles.layerBtns}>
                  <TouchableOpacity
                    style={[styles.iconBtn, i === 0 && styles.iconBtnDisabled]}
                    disabled={i === 0}
                    onPress={() => reorder(i, i - 1)}
                    accessibilityLabel="Bring forward">
                    <ChevronUpIcon size={18} color={t.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.iconBtn,
                      i === stack.length - 1 && styles.iconBtnDisabled,
                    ]}
                    disabled={i === stack.length - 1}
                    onPress={() => reorder(i, i + 1)}
                    accessibilityLabel="Send backward">
                    <ChevronDownIcon size={18} color={t.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => onSelect(inst.instanceId)}
                    accessibilityLabel="Edit layer">
                    <EditIcon size={16} color={isSel ? t.accent : t.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => removeOverlay(inst.instanceId)}
                    accessibilityLabel="Remove layer">
                    <TrashIcon size={16} color={t.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {selected && selectedItem ? (
        <View style={[styles.inspector, {borderTopColor: t.hairline}]}>
          <Text style={[styles.inspectorTitle, {color: t.text}]}>
            {selectedItem.name}
          </Text>

          {selectedItem.fields.map(f => {
            if (f.type === 'image') {
              const url = selected.fields?.[f.key] || '';
              return (
                <View key={f.key} style={styles.field}>
                  <SectionLabel tone="sub">{f.label}</SectionLabel>
                  <View style={styles.imageField}>
                    <View style={[styles.imageThumb, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
                      {url ? (
                        <Image source={{uri: url}} style={styles.imageThumbImg} resizeMode="contain" />
                      ) : (
                        <Text style={[styles.imageSampleTag, {color: t.textFaint}]}>Sample</Text>
                      )}
                    </View>
                    <View style={styles.imageActions}>
                      <Button
                        variant="secondary"
                        size="sm"
                        label={url ? 'Replace' : 'Choose'}
                        onPress={() => setImageField({key: f.key, category: f.imageCategory || 'crest'})}
                      />
                      {url ? (
                        // Revert to the bundled sample by clearing the field.
                        <Button
                          variant="ghost"
                          size="sm"
                          label="Use sample"
                          onPress={() => updateFields(selected.instanceId, {[f.key]: ''})}
                        />
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            }
            return (
              <View key={f.key} style={styles.field}>
                <SectionLabel tone="sub">{f.label}</SectionLabel>
                <TextField
                  value={String(selected.fields?.[f.key] ?? '')}
                  onChangeText={v =>
                    updateFields(selected.instanceId, {
                      [f.key]: f.type === 'number' ? v.replace(/[^0-9]/g, '') : v,
                    })
                  }
                  keyboardType={f.type === 'number' ? 'number-pad' : 'default'}
                  multiline={f.type === 'multiline'}
                  style={f.type === 'multiline' ? styles.multiline : null}
                />
              </View>
            );
          })}

          {selectedItem.themes.length ? (
            <View style={styles.field}>
              <SectionLabel tone="sub">Theme</SectionLabel>
              <ChipRow>
                {selectedItem.themes.map(th => (
                  <Chip
                    key={th}
                    label={th}
                    active={selected.theme === th}
                    onPress={() => setTheme(selected.instanceId, th)}
                  />
                ))}
              </ChipRow>
            </View>
          ) : null}

          {isScoreboard && !selectedItem.full ? (
            <View style={styles.field}>
              <SectionLabel tone="sub">Position</SectionLabel>
              <View style={styles.anchorGrid}>
                {OVERLAY_POSITIONS.map(pos => {
                  const active = selected.position === pos;
                  return (
                    <TouchableOpacity
                      key={pos}
                      onPress={() => setPosition(selected.instanceId, pos)}
                      style={[
                        styles.anchorChip,
                        {
                          backgroundColor: active ? t.accent : t.surfaceMuted,
                          borderColor: active ? t.accent : t.hairline,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.anchorText,
                          {color: active ? t.accentOn : t.textMuted},
                        ]}>
                        {POSITION_LABEL[pos] || pos}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : (
            <View style={styles.field}>
              <SectionLabel tone="sub">Position</SectionLabel>
              <Text style={[styles.fixedPosNote, {color: t.textSubtle}]}>
                {selectedItem.full
                  ? 'Fullscreen · fills the frame'
                  : `Fixed · ${FIXED_PLACE_LABEL[selected.position] || selected.position}`}
              </Text>
            </View>
          )}

          {/* Flattened graphics (some Figma lower thirds / matchup cards) carry
              no editable text or themes — say so instead of an empty inspector. */}
          {!isScoreboard &&
          selectedItem.fields.length === 0 &&
          selectedItem.themes.length === 0 ? (
            <Text style={[styles.noEditNote, {color: t.textSubtle}]}>
              This graphic has no editable text.
            </Text>
          ) : null}
        </View>
      ) : null}

      <MediaPickerSheet
        visible={imageField !== null}
        onClose={() => setImageField(null)}
        category={imageField?.category || 'crest'}
        selectedUrl={imageField ? selected?.fields?.[imageField.key] : null}
        onSelect={item => {
          if (imageField && selected) updateFields(selected.instanceId, {[imageField.key]: item.url});
        }}
      />
    </View>
  );
}
