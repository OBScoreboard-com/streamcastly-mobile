import React, {memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {View, Text, TextInput, Image, ScrollView, Animated, PanResponder, TouchableOpacity, StyleSheet} from 'react-native';
import {
  getCatalogItem,
  hasLiveTextFields,
  liveFieldSource,
  liveFieldValue,
  mediaPickerCategory,
} from '../../../components/overlays/catalog';
import OverlayBoundary from '../../../components/overlays/OverlayBoundary';
import {
  renderOverlayInstance,
  placeStyle,
  framePadding,
  usePreviewContext,
} from './OverlayStackCanvas';
import {ORIENTATION} from '../orientation';
import {
  clampFreePosition,
  clampScale,
  commitPlacement,
  fitScale,
  placementOf,
  placementPatch,
  snapToCenter,
  stepPlacement,
  isFreePosition,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
} from '../overlayPosition';
import {EyeIcon, EyeOffIcon, LayersIcon, ResetIcon, TrashIcon} from '../../../components/ui';
import MediaPickerSheet from '../../media/MediaPickerSheet';
import styles from './OverlayPlacementEditor.styles';

/**
 * PLACE THE GRAPHICS ON THE SHOT — drag with one finger, pinch with two.
 *
 * The Overlays pane decides WHICH graphics go out; this decides WHERE, and it
 * does it ON THE VIEWFINDER itself. Everything set here is written straight into
 * the same overlay stack the GO LIVE button hands to the live screen: what you
 * place is what gets burned into the broadcast, with no "apply" step to forget.
 *
 * IT IS NOT A SCREEN OF ITS OWN — THAT WAS THE MISTAKE, TWICE. First it was a
 * transparent Modal opened from the Overlays pane, which stacked it on the grid
 * it came from. Then it was a fourth pager page, which fixed the stacking but
 * kept the deeper problem: the graphics were arranged somewhere OTHER than the
 * screen the operator actually broadcasts from, so placing a board and swiping
 * back meant taking the last page's word for it. Now the layers are laid over
 * the running preview on the LIVE pane, which is the only place where "what the
 * viewer sees" and "what I am looking at" are the same thing. The camera is the
 * background; nothing is drawn behind the layers, and no capture session has to
 * be handed anywhere.
 *
 * WHAT IT DRAWS AND WHEN. The host gives it `box` — the encoded frame's rect on
 * screen, which is NOT the screen's own aspect (see `stagedBox` in
 * GoLiveScreen). While a layer is selected the box gets a hairline, a thirds
 * grid with emphasised centre lines, and corner ticks; with nothing selected it
 * draws no chrome at all. That split is the whole compromise on a viewfinder:
 * the frame edge is what stops a graphic being placed outside the picture, and
 * the midlines are what a drag snaps to — but a permanent box over the shot is
 * exactly the frame guide that was removed from this screen by request.
 * Selection is the moment it earns its place.
 *
 * WHY IT REUSES renderOverlayInstance. The layers are laid out here by exactly
 * the code OverlayStackCanvas uses to build the burned PNG — same widthFrac,
 * same per-instance scale, same anchor alignment, same frame padding. A second
 * implementation would drift, and the drift would only show up on a live
 * broadcast, which is the one place it cannot be fixed.
 *
 * Props:
 *   overlay      the useOverlayStack(...) store (edits go in as they happen)
 *   context      render context for the layers (sample score, team names)
 *   orientation  the broadcast's orientation — decides the frame's aspect
 *   box          {width, height, left, top} of the encoded frame on screen
 *   selected / onSelect
 *                the selected instanceId, OWNED BY THE HOST. It has to be,
 *                because the thing that clears a selection on a viewfinder is
 *                the tap-to-focus press, which belongs to the screen — see the
 *                note on deselection in GoLiveScreen.
 *   inspectorBottom
 *                how far up from the bottom of the screen to float the
 *                inspector, so it clears the host's own controls.
 *   editable     whether the layers may be dragged at all. FALSE is the
 *                monitor: the graphics are drawn on the shot exactly as they
 *                will burn in, but the screen belongs to the camera. Go Live
 *                keeps this off until EDIT is tapped on the rail, so framing a
 *                court never means picking up a scoreboard by accident.
 *   inspector    whether to float the layer controls over the host. A host with
 *                somewhere better to put them (Go Live docks them in its own
 *                control panel) passes false and renders <OverlayInspector>.
 *   onMeasure(instanceId, layout)
 *                each layer's measured size, for a host that docks the
 *                inspector and therefore needs the same size ceiling — pair it
 *                with `useOverlayScaleCap`.
 *   onGestureActive(bool)
 *                called as a placement gesture starts and ends. The host uses
 *                it to hold its pager still — see PlacementLayer, where the
 *                whole reason is written down.
 */
function OverlayPlacementEditor({
  overlay,
  context = {},
  orientation = ORIENTATION.LANDSCAPE,
  box,
  turn = null,
  rotation = 0,
  selected = null,
  onSelect,
  inspectorBottom = 0,
  onGestureActive,
  editable = true,
  inspector = true,
  onMeasure,
}) {
  const {stack, patchInstance} = overlay;
  const frameW = box?.width || 0;
  const frameH = box?.height || 0;

  // Triggered graphics fired, tick pinned — the same off-air context the burned
  // copy would get, from the one implementation, so what is dragged and what is
  // encoded cannot drift.
  const editorContext = usePreviewContext(context, stack);

  // index 0 = front, so paint reversed (last first) exactly like the canvas.
  const painted = useMemo(() => stack.filter(o => o.visible).slice().reverse(), [stack]);

  // A selection only means something while the layers can be moved: OFF the
  // edit mode this is a monitor of what goes out, and a monitor does not hold
  // one of its graphics highlighted.
  const selectedInst = editable
    ? stack.find(o => o.instanceId === selected) || null
    : null;

  const commit = useCallback(
    (instanceId, patch) => patchInstance(instanceId, patch),
    [patchInstance],
  );

  const {measure, fitFor} = useOverlayScaleCap(frameW, frameH, orientation);
  // ONE measurement, two readers. The host may dock the inspector in its own
  // control panel (Go Live does), and a second size ceiling worked out from a
  // second measurement is how the pinch and the stepper end up disagreeing
  // about what fits.
  const measureLayer = useCallback(
    (instanceId, layout) => {
      measure(instanceId, layout);
      onMeasure?.(instanceId, layout);
    },
    [measure, onMeasure],
  );

  // Last line of defence on the pager hold: a layer unmounted mid-gesture (the
  // sport changed under it, the stack was filtered) never reaches its own
  // release, and a host left holding its scroll disabled has a page nobody can
  // swipe off. Cheap to give back twice, fatal to give back never.
  const gestureRef = useRef(onGestureActive);
  gestureRef.current = onGestureActive;
  useEffect(() => () => gestureRef.current?.(false), []);

  return (
    // box-none: this covers the whole screen so the inspector can float over
    // the host's controls, but every pixel of it that is not a graphic or a
    // button belongs to the viewfinder underneath — tap-to-focus, pinch-to-zoom
    // and the pager all still reach it.
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {frameW > 0 ? (
        <View pointerEvents="box-none" style={[styles.frame, box, turn]}>
          {painted.map(inst => {
            const item = getCatalogItem(inst.catalogId);
            if (!item) return null;
            return (
              <PlacementLayer
                key={inst.instanceId}
                inst={inst}
                item={item}
                frameW={frameW}
                frameH={frameH}
                orientation={orientation}
                context={editorContext}
                editable={editable}
                selected={editable && selected === inst.instanceId}
                onSelect={onSelect}
                onChange={commit}
                onMeasure={measureLayer}
                onGestureActive={onGestureActive}
                rotation={rotation}
              />
            );
          })}

          {/* THE FRAME EDGE, ONLY WHILE PLACING. Drawn last so it sits over the
              graphics — a full-bleed title card would otherwise hide the very
              thing that says where the picture ends. It appears with the
              selection and goes with it: the edge is what stops a graphic being
              dragged out of the broadcast, and it is needed exactly while a
              finger is on one, but a permanent box over the shot is the frame
              guide this screen had removed by request. */}
          {selectedInst ? (
            <>
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frameEdge]} />
              <PlacementGrid />
              <View pointerEvents="none" style={[styles.tick, styles.tickTL]} />
              <View pointerEvents="none" style={[styles.tick, styles.tickTR]} />
              <View pointerEvents="none" style={[styles.tick, styles.tickBL]} />
              <View pointerEvents="none" style={[styles.tick, styles.tickBR]} />
            </>
          ) : null}
        </View>
      ) : null}

      {/* The inspector, FLOATED over the host's controls — the standalone
          arrangement, for a host that has nowhere to put it. Shown only with a
          selection: a control strip with no subject is chrome, and this screen
          is a viewfinder first. A host that CAN dock it (Go Live puts it in the
          bottom panel, in place of the go-live controls, while edit mode is on)
          passes `inspector={false}` and renders <OverlayInspector> itself. */}
      {inspector && selectedInst ? (
        <OverlayInspector
          overlay={overlay}
          selected={selectedInst.instanceId}
          orientation={orientation}
          fit={fitFor(selectedInst)}
          // DESELECT, EXPLICITLY. On a page you dismiss a selection by tapping
          // the empty canvas; on a viewfinder that same tap is tap-to-focus,
          // and the two cannot both own it. Rather than put a second
          // full-screen press surface over the shot — which would have taken
          // focus and the camera pinch with it — the way out is stated here,
          // next to the thing it closes.
          onDone={() => onSelect?.(null)}
          context={editorContext}
          style={{bottom: inspectorBottom}}
        />
      ) : null}
    </View>
  );
}

export default memo(OverlayPlacementEditor);

/**
 * MEASURE ONCE, RESIZE ANYWHERE.
 *
 * What a layer measured is what decides how much bigger it may get (`fitScale`)
 * AND where it has to sit once it is (`stepPlacement`), and the pinch, the −/+
 * stepper and the spent state of "+" all have to agree about both. `fitFor`
 * hands out that one answer.
 *
 * A ref rather than state — it is written on every layout and read only when a
 * limit is needed, and re-rendering the frame for it would re-parse every SVG
 * in it. That is safe because a layer's fit is scale-INVARIANT: `fitScale`
 * recovers the natural size from size ÷ scale, so a layout that predates the
 * last resize still gives the right ceiling.
 */
export function useOverlayScaleCap(frameW, frameH, orientation) {
  const sizes = useRef({});
  const measure = useCallback((instanceId, layout) => {
    sizes.current[instanceId] = layout;
  }, []);
  const fitFor = useCallback(
    inst => {
      const size = inst ? sizes.current[inst.instanceId] : null;
      const item = inst ? getCatalogItem(inst.catalogId) : null;
      const place = placementOf(inst, orientation, item);
      const cap = size
        ? fitScale({
            width: size.width,
            height: size.height,
            scale: place.scale,
            frameW,
            frameH,
            pad: layerPadding(place.position, item, frameW, frameH),
          })
        : MAX_OVERLAY_SCALE;
      return {cap, size, frameW, frameH};
    },
    [frameW, frameH, orientation],
  );
  return useMemo(() => ({measure, fitFor}), [measure, fitFor]);
}

/**
 * THE CONTROLS FOR THE SELECTED LAYER — size, order, visibility, reset,
 * delete, and the overlay's own text / theme / name fields.
 *
 * Its own component because it has two homes. FLOATED over the shot it is a
 * transient card that comes with a selection and goes with it. DOCKED (`docked`)
 * it takes over the host's control panel for as long as edit mode is on, and
 * then it must render with NO selection too — as a hint with its buttons spent
 * — because the panel's height decides how much of the screen is left for the
 * frame, and a panel that grew when a graphic was tapped would move the picture
 * out from under the finger that had just tapped it. Text fields therefore live
 * in a FIXED-HEIGHT slot when docked: selecting a layer fills the slot, it
 * does not grow it.
 *
 * Everything it changes goes through the same store the drag commits to, so
 * there is no apply step and nothing to keep in sync.
 */
export function OverlayInspector({
  overlay,
  selected = null,
  // Live names the bound text fields follow until Custom is switched on.
  context = {},
  // WHICH ARRANGEMENT it edits. Every layer holds one placement per broadcast
  // shape, so a size or a reset applies to the orientation on screen and leaves
  // the other alone — see overlayPosition#placementOf.
  orientation = ORIENTATION.LANDSCAPE,
  // The ceiling AND the geometry a resize has to be re-placed against — one
  // object from `useOverlayScaleCap#fitFor`, so the buttons and the pinch
  // cannot end up working from different measurements.
  fit = {cap: MAX_OVERLAY_SCALE},
  onDone,
  doneLabel = 'Done',
  hint = 'Tap a graphic to move, resize or edit it',
  docked = false,
  style,
}) {
  const {stack, patchInstance, toggleVisible, reorder, removeOverlay} = overlay;
  const inst = stack.find(o => o.instanceId === selected) || null;
  const item = inst ? getCatalogItem(inst.catalogId) : null;
  const place = placementOf(inst, orientation, item);
  const [imageField, setImageField] = useState(null);

  // The −/+ stepper. Pinching is the fast way and the one people reach for, but
  // it cannot land on a round number and it is unusable one-handed on a phone
  // being held up at a court, so the same value gets a coarse control too.
  //
  // It goes through `stepPlacement` rather than writing a scale, because a
  // dragged layer grows from its top-left corner and would otherwise be walked
  // out of the broadcast frame one tap at a time — see the note there.
  const step = useCallback(
    delta => {
      if (!inst) return;
      const next = stepPlacement({placement: place, delta, ...fit});
      // Written into THIS orientation's slot, over the placement it was
      // computed from — so a size change carries the position it belongs with
      // and the other orientation is not touched.
      if (next) {
        patchInstance(inst.instanceId, placementPatch(inst, orientation, {...place, ...next}));
      }
    },
    [inst, place, patchInstance, fit, orientation],
  );

  // Reset is PER ORIENTATION too: it puts this shape's arrangement back to the
  // catalog default and leaves whatever was set for the other one.
  const resetSelected = useCallback(() => {
    if (!inst || !item) return;
    patchInstance(
      inst.instanceId,
      placementPatch(inst, orientation, {position: item.defaultPosition, scale: 1}),
    );
  }, [inst, item, patchInstance, orientation]);

  const bringToFront = useCallback(() => {
    if (!inst) return;
    const from = stack.findIndex(o => o.instanceId === inst.instanceId);
    if (from > 0) reorder(from, 0);
  }, [inst, stack, reorder]);

  const deleteSelected = useCallback(() => {
    if (!inst) return;
    removeOverlay(inst.instanceId);
  }, [inst, removeOverlay]);

  // Floated, there is nothing to say without a selection. Docked, the slot has
  // to keep its height — see the note above.
  if (!docked && (!inst || !item)) return null;

  const scale = inst ? place.scale : 1;
  const visible = !inst || inst.visible;

  return (
    <View style={[styles.hud, docked && styles.hudDocked, style]}>
      <View style={styles.hudHead}>
        <Text style={[styles.hudName, !inst && styles.hudHint]} numberOfLines={1}>
          {item ? item.name : hint}
        </Text>
        {inst ? <Text style={styles.hudScale}>{Math.round(scale * 100)}%</Text> : null}
        {inst ? (
          <TouchableOpacity
            onPress={deleteSelected}
            activeOpacity={0.75}
            hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item?.name || 'overlay'}`}
            style={styles.hudDelete}>
            <TrashIcon size={16} color="#FA5252" />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={onDone}
          activeOpacity={0.75}
          hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
          accessibilityRole="button"
          accessibilityLabel={docked ? 'Done editing overlays' : 'Done placing this overlay'}
          style={styles.hudDone}>
          <Text style={styles.hudDoneText}>{doneLabel}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.hudRow}>
        <HudButton
          label="−"
          onPress={() => step(-0.1)}
          disabled={!inst || scale <= MIN_OVERLAY_SCALE}
          accessibilityLabel="Smaller"
        />
        <HudButton
          label="+"
          // Not MAX_OVERLAY_SCALE: "+" is spent once the graphic fills the
          // frame, which for a wide board happens well before 200%.
          onPress={() => step(0.1)}
          disabled={!inst || scale >= fit.cap}
          accessibilityLabel="Bigger"
        />
        <HudButton
          icon={<LayersIcon size={16} color="#F5F8FB" />}
          label="Front"
          onPress={bringToFront}
          disabled={!inst}
          accessibilityLabel="Bring to front"
        />
        <HudButton
          icon={
            visible ? (
              <EyeIcon size={16} color="#F5F8FB" />
            ) : (
              <EyeOffIcon size={16} color="#8A97A5" />
            )
          }
          label={visible ? 'Hide' : 'Show'}
          onPress={() => inst && toggleVisible(inst.instanceId)}
          disabled={!inst}
          accessibilityLabel={visible ? 'Hide layer' : 'Show layer'}
        />
        <HudButton
          icon={<ResetIcon size={15} color="#F5F8FB" />}
          label="Reset"
          onPress={resetSelected}
          disabled={!inst}
          accessibilityLabel="Reset position and size"
        />
      </View>
      {/* TEXT / THEME / NAMES. Docked this slot is a FIXED height so tapping a
          graphic cannot grow the panel and shove the frame out from under the
          finger that selected it. Floated it sizes to its content, capped. */}
      {docked || inst ? (
        <ScrollView
          style={docked ? styles.hudEditSlot : styles.hudEditFloat}
          contentContainerStyle={styles.hudEditBody}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          {inst && item ? (
            <InspectorFields
              item={item}
              inst={inst}
              overlay={overlay}
              context={context}
              onPickImage={setImageField}
            />
          ) : (
            <Text style={styles.hudEmpty}>
              Select a graphic to change what it says.
            </Text>
          )}
        </ScrollView>
      ) : null}
      <MediaPickerSheet
        visible={imageField !== null}
        onClose={() => setImageField(null)}
        category={imageField ? mediaPickerCategory(imageField.category) : undefined}
        title={imageField?.label}
        selectedUrl={imageField && inst ? inst.fields?.[imageField.key] : null}
        onSelect={picked => {
          if (imageField && inst) {
            overlay.updateFields(inst.instanceId, {[imageField.key]: picked.url});
          }
        }}
      />
    </View>
  );
}

function HudButton({label, icon, onPress, disabled, accessibilityLabel}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      style={[styles.hudBtn, disabled && styles.hudBtnOff]}>
      {icon}
      <Text style={[styles.hudBtnText, icon && styles.hudBtnTextWithIcon]}>{label}</Text>
    </TouchableOpacity>
  );
}

function HudChip({label, active, onPress}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityState={{selected: !!active}}
      style={[styles.hudChip, active && styles.hudChipOn]}>
      <Text style={[styles.hudChipText, active && styles.hudChipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

/**
 * Per-overlay text, theme, names and image slots — the same fields
 * OverlayManager offers, restyled for the viewfinder so a tap on the graphic
 * is enough to edit it. Image slots open the Media Library (flags, crests,
 * sponsors, player photos) rather than asking for a URL.
 */
function InspectorFields({item, inst, overlay, context, onPickImage}) {
  const {updateFields, setTheme, patchInstance} = overlay;
  const imageFields = (item.fields || []).filter(f => f.type === 'image');
  const textFields = (item.fields || []).filter(f => f.type !== 'image');
  const teamA = context?.teamA;
  const teamB = context?.teamB;
  const hasThemes = !!(item.themes && item.themes.length);
  const hasNames = !!item.configs?.hasCustomTeamNames;
  const hasAbbr = !!item.configs?.hasAbbreviateTeamNames;
  const liveText = hasLiveTextFields(item.id);

  if (!textFields.length && !imageFields.length && !hasThemes && !hasNames && !hasAbbr) {
    return <Text style={styles.hudEmpty}>This graphic has no editable text.</Text>;
  }

  return (
    <>
      {imageFields.map(f => {
        const url = inst.fields?.[f.key] || '';
        return (
          <View key={f.key} style={styles.hudField}>
            <Text style={styles.hudFieldLabel}>{f.label}</Text>
            <View style={styles.hudImageRow}>
              <View style={styles.hudImageThumb}>
                {url ? (
                  <Image source={{uri: url}} style={styles.hudImageThumbImg} resizeMode="contain" />
                ) : (
                  <Text style={styles.hudImageSample}>None</Text>
                )}
              </View>
              <View style={styles.hudImageActions}>
                <HudChip
                  label={url ? 'Replace' : 'Choose'}
                  onPress={() => onPickImage?.({key: f.key, category: f.imageCategory, label: f.label})}
                />
                {url ? (
                  <HudChip
                    label="Clear"
                    onPress={() => updateFields(inst.instanceId, {[f.key]: ''})}
                  />
                ) : null}
              </View>
            </View>
          </View>
        );
      })}
      {hasNames ? (
        <View style={styles.hudField}>
          <Text style={styles.hudFieldLabel}>Team names</Text>
          <View style={styles.hudChipRow}>
            <HudChip
              label="From match"
              active={!inst.useCustomTeamNames}
              onPress={() => patchInstance(inst.instanceId, {useCustomTeamNames: false})}
            />
            <HudChip
              label="Custom"
              active={!!inst.useCustomTeamNames}
              onPress={() => patchInstance(inst.instanceId, {useCustomTeamNames: true})}
            />
          </View>
          {inst.useCustomTeamNames && !liveText ? (
            <View style={styles.hudNameRow}>
              <TextInput
                value={String(inst.teamAName ?? '')}
                placeholder={teamA || 'Team A'}
                placeholderTextColor="rgba(245,248,251,0.35)"
                keyboardAppearance="dark"
                onChangeText={v => patchInstance(inst.instanceId, {teamAName: v})}
                style={[styles.hudInput, styles.hudInputFlex]}
              />
              <TextInput
                value={String(inst.teamBName ?? '')}
                placeholder={teamB || 'Team B'}
                placeholderTextColor="rgba(245,248,251,0.35)"
                keyboardAppearance="dark"
                onChangeText={v => patchInstance(inst.instanceId, {teamBName: v})}
                style={[styles.hudInput, styles.hudInputFlex]}
              />
            </View>
          ) : null}
          {liveText ? (
            <Text style={styles.hudFieldHint}>
              {inst.useCustomTeamNames
                ? 'Using the text you type below.'
                : 'Following the match teams — switch to Custom to type your own.'}
            </Text>
          ) : null}
        </View>
      ) : null}

      {textFields.map(f => {
        const liveSource = liveFieldSource(item.id, f.key);
        const liveNow = liveSource ? liveFieldValue(liveSource, teamA, teamB) : null;
        const locked = !!(liveSource && !inst.useCustomTeamNames);
        return (
          <View key={f.key} style={styles.hudField}>
            <Text style={styles.hudFieldLabel}>{f.label}</Text>
            <TextInput
              value={locked ? liveNow ?? '' : String(inst.fields?.[f.key] ?? '')}
              editable={!locked}
              placeholder={liveNow ?? String(f.default ?? '')}
              placeholderTextColor="rgba(245,248,251,0.35)"
              keyboardAppearance="dark"
              keyboardType={f.type === 'number' ? 'number-pad' : 'default'}
              multiline={f.type === 'multiline'}
              onChangeText={v =>
                updateFields(inst.instanceId, {
                  [f.key]: f.type === 'number' ? v.replace(/[^0-9]/g, '') : v,
                })
              }
              style={[
                styles.hudInput,
                f.type === 'multiline' && styles.hudInputMulti,
                locked && styles.hudInputLocked,
              ]}
            />
            {locked ? (
              <Text style={styles.hudFieldHint}>
                From the match — set Team names to Custom to edit.
              </Text>
            ) : null}
          </View>
        );
      })}

      {hasThemes ? (
        <View style={styles.hudField}>
          <Text style={styles.hudFieldLabel}>Theme</Text>
          <View style={styles.hudChipRow}>
            {item.themes.map(th => (
              <HudChip
                key={th}
                label={th}
                active={inst.theme === th}
                onPress={() => setTheme(inst.instanceId, th)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {hasAbbr ? (
        <View style={styles.hudField}>
          <Text style={styles.hudFieldLabel}>Name length</Text>
          <View style={styles.hudChipRow}>
            <HudChip
              label="Full"
              active={!inst.abbreviateTeamNames}
              onPress={() => patchInstance(inst.instanceId, {abbreviateTeamNames: false})}
            />
            <HudChip
              label="Short (3 letters)"
              active={!!inst.abbreviateTeamNames}
              onPress={() => patchInstance(inst.instanceId, {abbreviateTeamNames: true})}
            />
          </View>
        </View>
      ) : null}
    </>
  );
}

/**
 * One draggable, pinchable layer.
 *
 * THE GESTURE MOVES A TRANSFORM, NOT THE STORE. Writing every touch frame into
 * the stack would re-render the art — for the web-exported graphics that is an
 * SVG re-parse — on every one of them, and the drag would crawl. So the finger
 * drives a `translate`/`scale` on the wrapper, and the store is written ONCE on
 * release with the final numbers. What the operator sees during the drag and
 * what is committed at the end are the same transform, applied two different
 * ways — and handing over between the two is its own problem, solved by the
 * layout effect below rather than by resetting on release.
 *
 * THE COMMIT IS IN FRAME FRACTIONS, because that is what the compositor reads
 * (overlayPosition.isFreePosition) and it is resolution-independent: the same
 * stack burns correctly at 720p and 1080p, landscape or portrait.
 *
 * IT HOLDS THE PAGER OFF FOR THE LENGTH OF A TOUCH (`onGestureActive`). This
 * lives inside a horizontal paged ScrollView now, and a sideways drag on a
 * graphic is exactly the gesture that pager wants for itself: without the hold,
 * moving a board left turned the page instead, and the native scroll view
 * cancelling the touch mid-drag fired `onPanResponderTerminate`. The host
 * disables scrolling imperatively at GRANT — before any movement, so the pan
 * recogniser never starts — and re-enables it in `finish()`, which both release
 * and terminate run through. Touching a graphic therefore commits to placing
 * it; the way to turn the page is a swipe that starts anywhere else, which is
 * the whole frame minus the art.
 */
/**
 * Rule-of-thirds plus emphasised centre lines. Drawn only while a layer is
 * selected (same moment as the frame edge): a permanent grid over the shot is
 * chrome, but while placing it is the target a drag snaps onto. The midlines
 * are brighter so they read as the snap, not as just another third.
 */
function PlacementGrid() {
  return (
    <>
      <View pointerEvents="none" style={[styles.gridV, {left: '33.333%'}]} />
      <View pointerEvents="none" style={[styles.gridV, {left: '66.667%'}]} />
      <View pointerEvents="none" style={[styles.gridH, {top: '33.333%'}]} />
      <View pointerEvents="none" style={[styles.gridH, {top: '66.667%'}]} />
      <View pointerEvents="none" style={[styles.gridV, styles.gridMid, {left: '50%'}]} />
      <View pointerEvents="none" style={[styles.gridH, styles.gridMid, {top: '50%'}]} />
    </>
  );
}

/**
 * How much of the frame a layer is NOT allowed to use.
 *
 * Only the anchored layers are laid out inside the frame's padding
 * (OverlayStackCanvas#placeStyle); a dragged one is clamped to the frame edge
 * itself, and a full-bleed card or a coordinated `layout` ignores the padding
 * entirely. Growing an anchored board past the padded box would push it out
 * from under its own inset, which reads as a graphic that has come unstuck from
 * the edge it was hugging.
 */
function layerPadding(position, item, frameW, frameH) {
  if (isFreePosition(position) || item?.layout || item?.full) return 0;
  return framePadding(frameW, frameH);
}

function PlacementLayer({
  inst,
  item,
  frameW,
  frameH,
  orientation,
  context,
  editable = true,
  selected,
  onSelect,
  onChange,
  onMeasure,
  onGestureActive,
  // The turn the FRAME wears on screen. A finger's travel arrives in screen
  // coordinates and has to be rotated back into the frame's own before it can
  // move a layer — see the note in the move handler.
  rotation = 0,
}) {
  const pan = useRef(new Animated.ValueXY({x: 0, y: 0})).current;
  const zoom = useRef(new Animated.Value(1)).current;
  // What onLayout last measured: the art's size, and (for an anchored layer)
  // its origin inside the frame. An anchored layer has no stored coordinates —
  // this measurement is the only way to know where the flex alignment actually
  // put it, and it is what makes the first drag continue from where the graphic
  // visibly is instead of jumping.
  const measured = useRef({x: 0, y: 0, width: 0, height: 0});
  const g = useRef({
    dx: 0,
    dy: 0,
    ratio: 1,
    startDist: 0,
    startScale: 1,
    // The ceiling for THIS gesture, worked out once at grant from what the
    // layer measured — see `fitScale`. Fixed for the length of the touch: the
    // art's natural size is not changing under it, and recomputing per move
    // frame from a size the transform is already stretching would feed the
    // limit its own output.
    maxScale: MAX_OVERLAY_SCALE,
    origin: null,
  }).current;
  // Set between committing a gesture and the committed props coming back — the
  // window in which the transform must NOT be given up. See the layout effect.
  const settling = useRef(false);

  // THE ARRANGEMENT FOR THE SHAPE ON SCREEN. Each orientation holds its own
  // (overlayPosition#placementOf), so a drag here can never move the layer in
  // the other one.
  const place = placementOf(inst, orientation, item);
  const free = isFreePosition(place.position) ? clampFreePosition(place.position) : null;
  const laid = !free && item.layout ? item.layout : null;

  // Live values for the responder, which is created ONCE (recreating it
  // mid-gesture drops the touch). Everything it needs is read off this ref at
  // the moment it is needed, so nothing goes stale.
  const live = useRef({});
  live.current = {
    frameW,
    frameH,
    free,
    laid,
    pad: layerPadding(place.position, item, frameW, frameH),
    scale: place.scale,
    place,
    orientation,
    inst,
    instanceId: inst.instanceId,
    onChange,
    onSelect,
    onGestureActive,
    rotation,
  };

  // Built ONCE, lazily. `useRef(PanResponder.create(...))` would re-create the
  // responder on every render and throw it away, and rebinding one mid-gesture
  // is how a drag loses its touch.
  const responderRef = useRef(null);
  if (!responderRef.current) {
    responderRef.current = PanResponder.create({
      // Claims on touch DOWN: a tap selects, and a drag has to start from the
      // same touch or the first few pixels of every move would be lost.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const L = live.current;
        // Before a finger has moved: the pager's pan recogniser has nothing to
        // start from yet, so taking scrolling away here is what stops it
        // stealing the drag a moment later.
        L.onGestureActive?.(true);
        L.onSelect(L.instanceId);
        // A second touch landing inside the settling window owns the transform
        // now; letting the pending hand-over fire mid-gesture would zero it
        // under the finger.
        settling.current = false;
        g.dx = 0;
        g.dy = 0;
        g.ratio = 1;
        g.startDist = 0;
        g.startScale = L.scale;
        // The pinch's own limit, not the flat 200%: a board half the frame wide
        // stops at the frame, so the graphic can never be grown out of the
        // picture the viewer receives.
        g.maxScale = fitScale({
          width: measured.current.width,
          height: measured.current.height,
          scale: L.scale,
          frameW: L.frameW,
          frameH: L.frameH,
          pad: L.pad,
        });
        // Where the layer starts, in frame pixels. A free/laid layer knows its
        // own origin; an anchored one is wherever the flex alignment put it.
        g.origin = L.free
          ? {x: L.free.x * L.frameW, y: L.free.y * L.frameH}
          : L.laid
          ? {x: L.laid.x * L.frameW, y: L.laid.y * L.frameH}
          : {x: measured.current.x, y: measured.current.y};
      },
      onPanResponderMove: (evt, gs) => {
        // THE FINGER MOVES IN SCREEN SPACE, THE LAYER LIVES IN A TURNED FRAME.
        // `pan` is a translate on a child of the rotated view, so it is read in
        // the frame's own coordinates — feeding it raw screen travel would send
        // a graphic sideways when the finger went up. Rotating the delta back by
        // the frame's own turn is the whole correction (RN rotates clockwise, so
        // the frame's local +x points DOWN the screen at +90°).
        const t = live.current.rotation;
        const travel =
          t === 90
            ? {dx: gs.dy, dy: -gs.dx}
            : t === -90
            ? {dx: -gs.dy, dy: gs.dx}
            : {dx: gs.dx, dy: gs.dy};
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const d = Math.hypot(
            touches[0].pageX - touches[1].pageX,
            touches[0].pageY - touches[1].pageY,
          );
          if (!g.startDist) {
            // First frame of a pinch — or the frame after a finger was added or
            // lifted. Re-baseline rather than jumping: the distance is
            // meaningless until there is a previous one to compare it to.
            g.startDist = d || 1;
          } else {
            // Clamped HERE rather than on release, so the art stops growing at
            // the limit under the finger instead of springing back afterwards.
            const target = clampScale(g.startScale * (d / g.startDist), g.maxScale);
            g.ratio = target / g.startScale;
            zoom.setValue(g.ratio);
          }
        } else {
          g.startDist = 0;
        }
        // CLAMPED HERE, not on release — the same rule the pinch above follows.
        // The graphic stops dead at the frame edge under the finger instead of
        // being dragged into open space and springing back when it lifts, and
        // because the clamped travel is what `finish` commits, what was seen and
        // what is stored cannot disagree.
        //
        // The box is measured about its CENTRE, like the scale transform: at any
        // moment the layer's top-left is its pre-gesture origin shifted by half
        // the size it has gained or lost.
        const {width: mw, height: mh} = measured.current;
        const w = mw * g.ratio;
        const h = mh * g.ratio;
        const originX = (g.origin?.x || 0) + (mw - w) / 2;
        const originY = (g.origin?.y || 0) + (mh - h) / 2;
        const bound = (d, origin, extent, frame) => {
          // Inverted for art bigger than the frame: nothing fits, so the range
          // becomes "cover one edge or the other" and never opens a gap.
          const lo = Math.min(0, frame - extent) - origin;
          const hi = Math.max(0, frame - extent) - origin;
          return Math.min(hi, Math.max(lo, d));
        };
        g.dx = bound(travel.dx, originX, w, live.current.frameW);
        g.dy = bound(travel.dy, originY, h, live.current.frameH);
        // Magnetic snap onto the frame's middle, per axis — same window
        // commitPlacement uses, so what is seen under the finger is what is
        // stored on release. Convert through fractions so a 16:9 frame and a
        // 9:16 one both snap at the same visual closeness.
        const fw = live.current.frameW;
        const fh = live.current.frameH;
        if (fw > 0 && fh > 0 && w > 0 && h > 0) {
          const snapped = snapToCenter(
            {x: (originX + g.dx) / fw, y: (originY + g.dy) / fh},
            {w: w / fw, h: h / fh},
          );
          g.dx = snapped.x * fw - originX;
          g.dy = snapped.y * fh - originY;
        }
        pan.setValue({x: g.dx, y: g.dy});
      },
      onPanResponderRelease: () => finish(true),
      // TERMINATE DOES NOT COMMIT. It used to, on the reasoning that a gesture
      // stolen by something else should keep what the finger had already done
      // rather than snap back — true when the only thief was a Modal dismiss or
      // an incoming call. Inside a pager the usual thief is the page turn, and
      // committing there wrote a page swipe into the stack as a move: swiping
      // away from a graphic turned the page AND dragged the board off the side
      // of the frame, with no gesture the operator would recognise as either.
      // The hold above should stop the steal happening at all; this is what
      // makes the remaining cases harmless.
      onPanResponderTerminate: () => finish(false),
    });
  }
  const responder = responderRef.current;

  function finish(commitEdit) {
    const L = live.current;
    const size = measured.current;
    const origin = g.origin || {x: 0, y: 0};
    // Always, on every path out of here: the pager stays dead until it is given
    // back, and a path that forgets it leaves the page unswipable.
    L.onGestureActive?.(false);
    const reset = () => {
      pan.setValue({x: 0, y: 0});
      zoom.setValue(1);
      g.dx = 0;
      g.dy = 0;
      g.ratio = 1;
      g.startDist = 0;
    };
    // Nothing was committed on these paths, so the transform IS the only thing
    // holding the layer off its stored spot and zeroing it now is right.
    if (!commitEdit || !L.frameW || !L.frameH || !size.width) {
      reset();
      return;
    }
    // A tap with no movement selects and nothing else — committing a position
    // for it would convert an anchored layer to a free one for free, and an
    // anchor is worth keeping: it re-hugs the frame edge whatever height the
    // art works out to at another resolution.
    if (Math.abs(g.dx) < 2 && Math.abs(g.dy) < 2 && Math.abs(g.ratio - 1) < 0.01) {
      reset();
      return;
    }
    // THE TRANSFORM IS HELD UNTIL THE COMMIT COMES BACK AS PROPS — see
    // `settling` below. Zeroing it here is what made a released drag jump to
    // the old position and then to the new one.
    settling.current = true;
    // Into THIS orientation's slot. What the gesture produces is a complete
    // placement — a position and a scale — so it replaces the slot wholesale
    // and leaves the other orientation's arrangement untouched.
    L.onChange(
      L.instanceId,
      placementPatch(
        L.inst,
        L.orientation,
        commitPlacement({
          origin,
          size,
          dx: g.dx,
          dy: g.dy,
          startScale: g.startScale,
          ratio: g.ratio,
          maxScale: g.maxScale,
          frameW: L.frameW,
          frameH: L.frameH,
        }),
      ),
    );
  }

  /**
   * THE HAND-OVER, AND WHY IT CANNOT HAPPEN ON RELEASE.
   *
   * A placed layer is drawn by TWO things that do not flush at the same time:
   *
   *   1. the gesture transform — `pan`/`zoom` on an Animated.Value with no
   *      native animation attached, so `setValue` reaches the view IMMEDIATELY,
   *      as a `setNativeProps` on the spot;
   *   2. the committed position and size — `left`/`top` percentages, and the
   *      art's width, which bakes `scaleOf(inst)` (OverlayStackCanvas
   *      #renderOverlayInstance). Those are REACT props: they only exist after
   *      the store update re-renders this component.
   *
   * Zeroing the transform on release therefore lands a frame early. For that
   * frame the layer has no offset and no new position — it is back where the
   * drag started — and the commit arrives after, which is the "jumps back, then
   * jumps forward" the drag was reported as. The distance is exactly the drag,
   * so the longer the move the worse it reads.
   *
   * So the transform is kept until the committed props arrive (`settling`), and
   * zeroed in a LAYOUT effect on the render that carries them: the two updates
   * are then in the same commit and reach native together, which is what the
   * release-time reset only claimed to do. Layout, not a passive effect — a
   * passive one runs after paint and would show the double offset for a frame,
   * the same bug mirrored.
   *
   * `inst` is the dep because the store hands back a NEW instance object for
   * every patch (`useOverlayStack#patchInstance` spreads), so its identity IS
   * the signal that the commit has landed. The flag keeps every other reason
   * this component re-renders out of it.
   */
  useLayoutEffect(() => {
    if (!settling.current) return;
    settling.current = false;
    pan.setValue({x: 0, y: 0});
    zoom.setValue(1);
    g.dx = 0;
    g.dy = 0;
    g.ratio = 1;
    g.startDist = 0;
  }, [inst, pan, zoom, g]);

  // Memoised on VALUES: rebuilding this element every render would re-run every
  // string transform in the art and hand SvgXml a new document to parse (see
  // CLAUDE.md → "Rendering an exported art is expensive").
  const node = useMemo(
    () => renderOverlayInstance(item, inst, context, frameW, false, orientation),
    [item, inst, context, frameW, orientation],
  );
  if (!node) return null;

  // Identical to OverlayStackCanvas's three placement modes — free, the item's
  // own coordinated layout, or the named anchor. `box-none` on the anchored
  // wrapper is what lets a tap fall through the full-frame alignment box to
  // whatever is actually underneath it.
  const wrapStyle = free
    ? {position: 'absolute', left: `${free.x * 100}%`, top: `${free.y * 100}%`}
    : laid
    ? {position: 'absolute', left: `${laid.x * 100}%`, top: `${laid.y * 100}%`}
    : [
        StyleSheet.absoluteFill,
        placeStyle(place.position, item.full, framePadding(frameW, frameH)),
      ];

  return (
    // OUT OF EDIT MODE THE ART IS NOT TOUCHABLE. The layers are still drawn —
    // this is the operator's monitor of what goes out — but the whole screen
    // belongs to the camera again: tap-to-focus, pinch-to-zoom and the pager
    // must not be intercepted by a graphic that is only being shown.
    <View style={wrapStyle} pointerEvents={editable ? 'box-none' : 'none'}>
      <Animated.View
        {...(editable ? responder.panHandlers : null)}
        onLayout={e => {
          measured.current = e.nativeEvent.layout;
          // Reported up so the inspector's stepper shares the pinch's ceiling —
          // two ways to grow a graphic that stopped at different sizes would be
          // two different rules about what fits the broadcast.
          onMeasure?.(inst.instanceId, e.nativeEvent.layout);
        }}
        style={{
          transform: [
            {translateX: pan.x},
            {translateY: pan.y},
            {scale: zoom},
          ],
        }}>
        {/* The art itself is never allowed to throw the editor down with it —
            same guard the canvas puts around every layer. */}
        <OverlayBoundary>{node}</OverlayBoundary>
        {selected ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.selection]} /> : null}
      </Animated.View>
    </View>
  );
}
