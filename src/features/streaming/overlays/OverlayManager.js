import React, {useState, useMemo, useCallback, useEffect, useRef} from 'react';
import {View, Text, Image, TouchableOpacity, Animated, PanResponder} from 'react-native';
import {
  getCatalogItem,
  hasLiveTextFields,
  liveFieldSource,
  liveFieldValue,
  mediaPickerCategory,
} from '../../../components/overlays/catalog';
import OverlayStackCanvas from './OverlayStackCanvas';
import OverlayColorEditor from './OverlayColorEditor';
import {ORIENTATION, frameHeight} from '../orientation';
import {
  isFreePosition,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  OVERLAY_POSITIONS,
  placementOf,
} from '../overlayPosition';
import MediaPickerSheet from '../../media/MediaPickerSheet';
import {useTheme} from '../../../theme/ThemeContext';
import {
  HelperText,
  SectionLabel,
  TextField,
  Chip,
  ChipRow,
  Button,
  EyeIcon,
  EyeOffIcon,
  GripIcon,
  EditIcon,
  TrashIcon,
  PlusIcon,
} from '../../../components/ui';
import styles from './OverlayManager.styles';

// Vertical gap between layer rows — must match styles.list `gap` so the drag
// maths (row pitch = height + gap) lines up with what's on screen.
const LIST_GAP = 8;

// Singular per-layer labels (the library tabs use the plural forms from
// OVERLAY_CATEGORIES). Old ids stay resolvable because instances persist the
// category they were saved with.
const CATEGORY_LABEL = {
  scoreboard: 'Scoreboard',
  matchup: 'Matchup',
  title: 'Title',
  lowerThird: 'Lower Third',
  watchAlong: 'Watch-Along',
  ticker: 'Ticker',
  counter: 'Timer',
  subscribe: 'Subscribe',
  sponsor: 'Sponsor',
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
 *   onDragActiveChange  (bool) => void — fires when a layer drag starts/ends.
 *                   Host screens use it to set scrollEnabled={false} on their
 *                   ScrollView so the page doesn't scroll under the drag.
 */
export default function OverlayManager({
  overlay,
  sport,
  onAddPress,
  previewContext = null,
  previewWidth = 260,
  // The preview must show the aspect the broadcast will actually go out at —
  // a 16:9 box while streaming 9:16 misrepresents where every layer sits.
  previewOrientation = ORIENTATION.LANDSCAPE,
  onDragActiveChange,
  // False in pre-auth hosts (onboarding): the Media Library needs a Supabase
  // session, so image fields show the bundled sample with a hint instead of
  // Choose/Replace, and the picker sheet is not mounted at all.
  mediaEnabled = true,
}) {
  const {palette: t} = useTheme();
  const {
    stack,
    staged,
    dirty,
    removeOverlay,
    updateFields,
    toggleVisible,
    patchInstance,
    setTheme,
    setPosition,
    setFreePosition,
    setScale,
    setColors,
    resetColors,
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
  // A layer holds one arrangement PER ORIENTATION and this manager edits the
  // one belonging to the broadcast it is previewing — see
  // overlayPosition#placementOf. Reading `selected.position` directly would
  // show, and then overwrite, whichever arrangement happened to be top-level.
  const selectedPlace = placementOf(selected, previewOrientation, selectedItem);
  // Only scoreboards are freely placeable on the 6 broadcast anchors; lower
  // thirds, sponsors, titles and matchup cards live at the fixed spot shown in
  // their preview, so they get text controls instead of a position grid.
  const isScoreboard = selectedItem?.category === 'scoreboard';

  const onSelect = useCallback(
    id => setSelectedId(prev => (prev === id ? null : id)),
    [],
  );

  // ── Drag-to-place on the preview ────────────────────────────────────────
  // Converts a touch on the preview stage into the selected layer's {x, y}
  // fraction of the frame. The frame is the CANVAS, not the stage — the stage
  // letterboxes it — so the canvas box is derived from previewWidth and the
  // stage's measured height. Refs, not state: the responder is created once and
  // must read the live selection without being rebuilt mid-gesture.
  const previewSize = useRef({width: 0, height: 0});
  const selectedIdRef = useRef(null);
  selectedIdRef.current = selectedId;
  const selectedFullRef = useRef(false);
  selectedFullRef.current = !!selectedItem?.full;
  const orientationRef = useRef(previewOrientation);
  orientationRef.current = previewOrientation;

  // The layer's {x, y} when the drag began; moves apply a delta to it, so the
  // graphic tracks the finger instead of jumping its corner under it.
  const dragOriginRef = useRef(null);
  const selectedPosRef = useRef(null);
  selectedPosRef.current = selectedPlace.position ?? null;
  const selectedWidthFracRef = useRef(0.4);
  selectedWidthFracRef.current =
    (selectedItem?.layout ? selectedItem.layout.w : selectedItem?.widthFrac || 0.4) *
    selectedPlace.scale;

  const canvasBox = useCallback(() => {
    const {width: stageW, height: stageH} = previewSize.current;
    if (!stageW || !stageH) return null;
    // The stage letterboxes the canvas, so drag maths works in CANVAS space.
    const canvasW = Math.min(previewWidth, stageW);
    const canvasH = frameHeight(canvasW, previewOrientation);
    return {canvasW, canvasH, originX: (stageW - canvasW) / 2, originY: (stageH - canvasH) / 2};
  }, [previewWidth, previewOrientation]);

  const beginDrag = useCallback(
    e => {
      const box = canvasBox();
      if (!box) return;
      const pos = selectedPosRef.current;
      const start = isFreePosition(pos)
        ? pos
        : // Still on an anchor, so there is no {x, y} to move from. Seed it
          // under the finger — centred horizontally on the known width, top
          // edge just above the touch — and let the delta take over.
          {
            x: (e.nativeEvent.locationX - box.originX) / box.canvasW - selectedWidthFracRef.current / 2,
            y: (e.nativeEvent.locationY - box.originY) / box.canvasH - 0.05,
          };
      dragOriginRef.current = {
        x: start.x,
        y: start.y,
        touchX: e.nativeEvent.locationX,
        touchY: e.nativeEvent.locationY,
      };
      if (!isFreePosition(pos)) setFreePosition(selectedIdRef.current, start, orientationRef.current);
    },
    [canvasBox, setFreePosition],
  );

  const moveDrag = useCallback(
    e => {
      const box = canvasBox();
      const origin = dragOriginRef.current;
      const id = selectedIdRef.current;
      if (!box || !origin || !id) return;
      setFreePosition(
        id,
        {
          x: origin.x + (e.nativeEvent.locationX - origin.touchX) / box.canvasW,
          y: origin.y + (e.nativeEvent.locationY - origin.touchY) / box.canvasH,
        },
        orientationRef.current,
      );
    },
    [canvasBox, setFreePosition],
  );

  const placeResponder = useMemo(
    () =>
      PanResponder.create({
        // Only claim the gesture when a placeable layer is selected, so the
        // preview stays inert (and the page keeps scrolling) otherwise.
        onStartShouldSetPanResponder: () =>
          !!selectedIdRef.current && !selectedFullRef.current,
        onMoveShouldSetPanResponder: () =>
          !!selectedIdRef.current && !selectedFullRef.current,
        onPanResponderGrant: beginDrag,
        onPanResponderMove: moveDrag,
        onPanResponderRelease: () => {
          dragOriginRef.current = null;
        },
        onPanResponderTerminate: () => {
          dragOriginRef.current = null;
        },
      }),
    [beginDrag, moveDrag],
  );

  // ── Long-press drag-to-reorder ──────────────────────────────────────────
  // Long-press a row (grip or body) to lift it, drag vertically, release to
  // drop. The pan responder on the list CAPTURES move events only while a row
  // is lifted, which steals the gesture from both the row's touchable and any
  // parent ScrollView (both host screens scroll).
  const [dragIndex, setDragIndex] = useState(null);
  const [dropIndex, setDropIndex] = useState(null);
  const dragIndexRef = useRef(null);
  const dropIndexRef = useRef(null);
  const containerGrantedRef = useRef(false);
  const stackLenRef = useRef(stack.length);
  stackLenRef.current = stack.length;
  const rowHRef = useRef(52); // measured from the first row's onLayout
  const dragY = useRef(new Animated.Value(0)).current;
  const reorderRef = useRef(reorder);
  reorderRef.current = reorder;
  const onDragActiveRef = useRef(onDragActiveChange);
  onDragActiveRef.current = onDragActiveChange;

  const finishDrag = useCallback(
    commit => {
      const from = dragIndexRef.current;
      const to = dropIndexRef.current;
      dragIndexRef.current = null;
      dropIndexRef.current = null;
      containerGrantedRef.current = false;
      setDragIndex(null);
      setDropIndex(null);
      dragY.setValue(0);
      onDragActiveRef.current?.(false);
      if (commit && from != null && to != null && from !== to) {
        reorderRef.current(from, to);
      }
    },
    [dragY],
  );

  const startDrag = useCallback(
    i => {
      dragIndexRef.current = i;
      dropIndexRef.current = i;
      containerGrantedRef.current = false;
      dragY.setValue(0);
      setDragIndex(i);
      setDropIndex(i);
      // Tell the host to freeze its ScrollView — a JS pan responder can't
      // reliably out-wrestle the native scroll gesture on its own.
      onDragActiveRef.current?.(true);
    },
    [dragY],
  );

  // Long-press that never moves: the pan responder never activates, so the
  // row's own pressOut has to put the lifted row back down.
  const onRowPressOut = useCallback(() => {
    if (dragIndexRef.current != null && !containerGrantedRef.current) {
      finishDrag(false);
    }
  }, [finishDrag]);

  const listPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: () => {
        if (dragIndexRef.current == null) return false;
        // Flag before the row's touchable gets terminated, so its pressOut
        // (fired by the cancellation) doesn't end the drag we're starting.
        containerGrantedRef.current = true;
        return true;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        const from = dragIndexRef.current;
        if (from == null) return;
        dragY.setValue(g.dy);
        const pitch = rowHRef.current + LIST_GAP;
        const to = Math.max(
          0,
          Math.min(stackLenRef.current - 1, from + Math.round(g.dy / pitch)),
        );
        if (to !== dropIndexRef.current) {
          dropIndexRef.current = to;
          setDropIndex(to);
        }
      },
      onPanResponderRelease: () => finishDrag(true),
      onPanResponderTerminate: () => finishDrag(false),
    }),
  ).current;

  // Neighbours step aside so the drop slot is always visible while dragging.
  const shiftFor = i => {
    if (dragIndex == null || dropIndex == null || i === dragIndex) return 0;
    const pitch = rowHRef.current + LIST_GAP;
    if (dragIndex < dropIndex && i > dragIndex && i <= dropIndex) return -pitch;
    if (dragIndex > dropIndex && i >= dropIndex && i < dragIndex) return pitch;
    return 0;
  };

  return (
    <View>
      {previewContext ? (
        <View style={styles.previewWrap}>
          <View style={styles.previewHead}>
            <Text style={[styles.previewLabel, {color: t.textSubtle}]}>PREVIEW</Text>
            {selected && !selectedItem?.full ? (
              <Text style={[styles.previewHint, {color: t.textFaint}]} numberOfLines={1}>
                Drag to place {selectedItem?.name}
              </Text>
            ) : null}
          </View>
          {/* Dragging anywhere on the stage moves the SELECTED layer. Moving
              whichever layer happens to be under the finger would need
              hit-testing composited art, and would make overlapping layers a
              lottery — the inspector selection is the unambiguous target. */}
          <View
            style={styles.previewStage}
            onLayout={e => {
              previewSize.current = e.nativeEvent.layout;
            }}
            {...placeResponder.panHandlers}>
            <OverlayStackCanvas
              stack={stack}
              context={previewContext}
              width={previewWidth}
              orientation={previewOrientation}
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
        <Button variant="primary" size="sm" onPress={onAddPress} accessibilityLabel="Add overlay">
          <View style={styles.addBtnInner}>
            <PlusIcon size={15} color={t.accentOn} strokeWidth={2.6} />
            <Text style={[styles.addBtnText, {color: t.accentOn}]}>Add Overlay</Text>
          </View>
        </Button>
      </View>

      {stack.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyText, {color: t.textSubtle}]}>
            No overlays yet — add a scoreboard, lower third or sponsor card.
          </Text>
          <Button
            variant="primary"
            size="lg"
            onPress={onAddPress}
            accessibilityLabel="Add your first overlay"
            style={styles.emptyAddBtn}>
            <View style={styles.addBtnInner}>
              <PlusIcon size={18} color={t.accentOn} strokeWidth={2.6} />
              <Text style={[styles.addBtnText, styles.addBtnTextLg, {color: t.accentOn}]}>
                Add Your First Overlay
              </Text>
            </View>
          </Button>
        </View>
      ) : (
        <>
          {stack.length > 1 ? (
            <Text style={[styles.reorderHint, {color: t.textFaint}]}>
              Hold and drag a layer to reorder — top of the list is in front.
            </Text>
          ) : null}
          <View style={styles.list} {...listPan.panHandlers}>
            {stack.map((inst, i) => {
              const item = getCatalogItem(inst.catalogId);
              const isSel = inst.instanceId === selectedId;
              const isDragging = i === dragIndex;
              // Long-press (grip or row body) lifts the row for dragging.
              const dragHandleProps = {
                onLongPress: () => startDrag(i),
                delayLongPress: 180,
                onPressOut: onRowPressOut,
              };
              return (
                <Animated.View
                  key={inst.instanceId}
                  onLayout={
                    i === 0
                      ? e => {
                          rowHRef.current = e.nativeEvent.layout.height;
                        }
                      : undefined
                  }
                  style={
                    isDragging
                      ? [styles.rowLift, {transform: [{translateY: dragY}], shadowColor: t.shadow}]
                      : {transform: [{translateY: shiftFor(i)}]}
                  }>
                  <View
                    style={[
                      styles.layerRow,
                      {
                        backgroundColor: t.elevated,
                        borderColor: isDragging || isSel ? t.accent : t.hairline,
                      },
                    ]}>
                    <TouchableOpacity
                      {...dragHandleProps}
                      style={styles.gripBtn}
                      accessibilityLabel="Hold and drag to reorder">
                      <GripIcon size={16} color={t.textFaint} style={styles.grip} />
                    </TouchableOpacity>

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
                      onPress={() => onSelect(inst.instanceId)}
                      {...dragHandleProps}>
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
                        {/* Resolve through the CATALOG item, not the stored
                            instance — saves predating a recategorisation
                            carry the old id, and the label should follow the
                            library, not history. */}
                        {CATEGORY_LABEL[item?.category ?? inst.category] ||
                          inst.category}
                      </Text>
                    </TouchableOpacity>

                    <View style={styles.layerBtns}>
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
                </Animated.View>
              );
            })}
          </View>
        </>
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
                    {mediaEnabled ? (
                      <View style={styles.imageActions}>
                        <Button
                          variant="secondary"
                          size="sm"
                          label={url ? 'Replace' : 'Choose'}
                          onPress={() => setImageField({key: f.key, category: mediaPickerCategory(f.imageCategory)})}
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
                    ) : (
                      <Text style={[styles.fixedPosNote, {color: t.textSubtle}]}>
                        Sign in to add your own images — a sample is shown for
                        now.
                      </Text>
                    )}
                  </View>
                </View>
              );
            }
            // A field bound to the match ignores what is typed until the
            // overlay is switched to Custom — show the live value as the
            // placeholder so the inspector matches what goes on air.
            const liveSource = liveFieldSource(selectedItem.id, f.key);
            const liveNow = liveSource
              ? liveFieldValue(liveSource, previewContext?.teamA, previewContext?.teamB)
              : null;
            if (liveSource && !selected.useCustomTeamNames) {
              return (
                <View key={f.key} style={styles.field}>
                  <SectionLabel tone="sub">{f.label}</SectionLabel>
                  <TextField value={liveNow ?? ''} editable={false} />
                  <HelperText>From the match — set Team names to Custom to edit.</HelperText>
                </View>
              );
            }
            return (
              <View key={f.key} style={styles.field}>
                <SectionLabel tone="sub">{f.label}</SectionLabel>
                <TextField
                  placeholder={liveNow ?? undefined}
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

          {/* Capability-gated name controls (web parity: configs.*). Only the
              overlays that declare support get them. */}
          {selectedItem.configs?.hasCustomTeamNames ? (
            <View style={styles.field}>
              <SectionLabel tone="sub">Team names</SectionLabel>
              <ChipRow>
                <Chip
                  label="From match"
                  active={!selected.useCustomTeamNames}
                  onPress={() => patchInstance(selected.instanceId, {useCustomTeamNames: false})}
                />
                <Chip
                  label="Custom"
                  active={!!selected.useCustomTeamNames}
                  onPress={() => patchInstance(selected.instanceId, {useCustomTeamNames: true})}
                />
              </ChipRow>
              {/* A scoreboard overrides the NAMES it draws; a title card
                  overrides its own text line instead (that is what the web
                  gates on `useCustomTeamNames`), so it needs no inputs here —
                  its text fields above become live. */}
              {selected.useCustomTeamNames && !hasLiveTextFields(selectedItem.id) ? (
                <View style={styles.nameFields}>
                  <TextField
                    value={String(selected.teamAName ?? '')}
                    placeholder={previewContext?.teamA || 'Team A'}
                    onChangeText={v => patchInstance(selected.instanceId, {teamAName: v})}
                  />
                  <TextField
                    value={String(selected.teamBName ?? '')}
                    placeholder={previewContext?.teamB || 'Team B'}
                    onChangeText={v => patchInstance(selected.instanceId, {teamBName: v})}
                  />
                </View>
              ) : null}
              {hasLiveTextFields(selectedItem.id) ? (
                <HelperText>
                  {selected.useCustomTeamNames
                    ? 'Using the text you type below.'
                    : 'Following the match teams — switch to Custom to type your own.'}
                </HelperText>
              ) : null}
            </View>
          ) : null}

          {selectedItem.configs?.hasAbbreviateTeamNames ? (
            <View style={styles.field}>
              <SectionLabel tone="sub">Name length</SectionLabel>
              <ChipRow>
                <Chip
                  label="Full"
                  active={!selected.abbreviateTeamNames}
                  onPress={() => patchInstance(selected.instanceId, {abbreviateTeamNames: false})}
                />
                <Chip
                  label="Short (3 letters)"
                  active={!!selected.abbreviateTeamNames}
                  onPress={() => patchInstance(selected.instanceId, {abbreviateTeamNames: true})}
                />
              </ChipRow>
            </View>
          ) : null}

          {/* Colours — only rendered when the overlay actually exposes slots,
              and only the slots that paint something in the current sport. */}
          <OverlayColorEditor
            item={selectedItem}
            instance={selected}
            sport={sport}
            onChange={patch => setColors(selected.instanceId, patch)}
            onReset={() => resetColors(selected.instanceId)}
          />

          {!selectedItem.full ? (
            <View style={styles.field}>
              <SectionLabel tone="sub">Size</SectionLabel>
              <View style={[styles.scaleRow, {borderColor: t.hairline, backgroundColor: t.surfaceMuted}]}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Smaller"
                  disabled={selectedPlace.scale <= MIN_OVERLAY_SCALE}
                  onPress={() =>
                    setScale(selected.instanceId, selectedPlace.scale - 0.05, previewOrientation)
                  }
                  style={[styles.scaleBtn, selectedPlace.scale <= MIN_OVERLAY_SCALE && styles.disabled]}>
                  <Text style={[styles.scaleBtnText, {color: t.text}]}>−</Text>
                </TouchableOpacity>
                <Text style={[styles.scaleValue, {color: t.text}]}>
                  {Math.round(selectedPlace.scale * 100)}%
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Larger"
                  disabled={selectedPlace.scale >= MAX_OVERLAY_SCALE}
                  onPress={() =>
                    setScale(selected.instanceId, selectedPlace.scale + 0.05, previewOrientation)
                  }
                  style={[styles.scaleBtn, selectedPlace.scale >= MAX_OVERLAY_SCALE && styles.disabled]}>
                  <Text style={[styles.scaleBtnText, {color: t.text}]}>＋</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {isScoreboard && !selectedItem.full ? (
            <View style={styles.field}>
              <SectionLabel tone="sub">Position</SectionLabel>
              <View style={styles.anchorGrid}>
                {OVERLAY_POSITIONS.map(pos => {
                  const active = selectedPlace.position === pos;
                  return (
                    <TouchableOpacity
                      key={pos}
                      onPress={() => setPosition(selected.instanceId, pos, previewOrientation)}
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
              {isFreePosition(selectedPlace.position) ? (
                <Text style={[styles.fixedPosNote, {color: t.textSubtle}]}>
                  Placed by hand — pick an anchor to snap it back.
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.field}>
              <SectionLabel tone="sub">Position</SectionLabel>
              <Text style={[styles.fixedPosNote, {color: t.textSubtle}]}>
                {selectedItem.full
                  ? 'Fullscreen · fills the frame'
                  : isFreePosition(selectedPlace.position)
                  ? 'Placed by hand — drag it on the preview.'
                  : `${FIXED_PLACE_LABEL[selectedPlace.position] || selectedPlace.position} · drag on the preview to move it`}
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

      {mediaEnabled ? (
        <MediaPickerSheet
          visible={imageField !== null}
          onClose={() => setImageField(null)}
          category={imageField?.category}
          title={imageField ? selectedItem?.fields?.find(f => f.key === imageField.key)?.label : undefined}
          selectedUrl={imageField ? selected?.fields?.[imageField.key] : null}
          onSelect={item => {
            if (imageField && selected) updateFields(selected.instanceId, {[imageField.key]: item.url});
          }}
        />
      ) : null}
    </View>
  );
}
