# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Padel Scoreboard (product name "Stream Castly") is a React Native app (RN 0.85, React 19, New Arch enabled) that streams a phone/tablet camera feed via RTMP to YouTube / Twitch / TikTok / custom endpoints, with broadcast overlays burned into the encoded video. It is **multi-sport** — padel, tennis, badminton, pickleball, table tennis — and supports a **stack of overlays** (a scoreboard plus lower-thirds, sponsors, title cards) composited together, editable **live** during the broadcast via a Program/Preview/TAKE model. The app launches in portrait and supports rotation everywhere except the live `StreamScreen`, which is locked to landscape (broadcasts always go out in landscape).

The overlay-stack / multi-sport / live-production redesign is documented in **`docs/streams-redesign.md`** — read it before touching scoring, overlays, the templates/streams model, or `StreamScreen`.

## Common commands

```sh
npm start                 # Metro dev server
npm run ios               # build + run iOS (requires `bundle exec pod install` in ios/ first)
npm run android           # build + run Android
npm run lint              # eslint
npm test                  # jest (single file: npx jest path/to/file.test.tsx)
```

iOS native deps: `cd ios && bundle install && bundle exec pod install`. The Podfile contains a `post_install` patch that rewrites `node_modules/react-native-view-shot/ios/RNViewShot.mm` to work under New Arch (RCTScrollView was removed) — re-running `pod install` re-applies it. If the patch ever fails to apply cleanly, check whether react-native-view-shot has been upgraded.

## Architecture

The app is a thin JS/React shell over per-platform native streaming pipelines. Navigation (`src/navigation/AppNavigator.js`) is a bottom-tab shell (Home/Templates, Teams, History, Settings) with the streaming flow pushed on a root stack: Home → `StreamDetailScreen` (the stream hub) → `StreamSetupScreen` (destination/quality) → `OverlaySelectScreen`/`StreamPreviewScreen` → `StreamScreen` (live, landscape-locked). `StreamTypeScreen`/`CommonOverlaysScreen` cover the non-sport "common" stream path. The interesting logic lives at the JS↔native boundary and in the overlay-stack compositor.

### Folder layout — feature-based

Code is organised by **feature**, not by file type:

```
src/
  features/
    auth/        AuthContext, supabase, LoginScreen+styles, RegisterScreen+styles
    history/     MatchHistoryScreen+styles, data.js
    settings/    SettingsScreen+styles
    streaming/   StreamScreen, StreamSetupScreen, StreamTypeScreen, StreamPreviewScreen,
                 CommonOverlaysScreen, StreamDestinationsScreen, OverlaySelectScreen,
                 StreamingBridge, useStreaming, platforms, bandwidthCheck,
                 AudioLevelMeter, StreamStatusIndicator,
                 scoring/  (padel + tennisStyle + rallyPoint engines, registry index.js,
                            useMatchScore)
                 overlays/ (useOverlayStack, OverlayManager, OverlayLibrarySheet,
                            OverlayPicker, OverlayTile, OverlayPlacementEditor,
                            OverlayStackCanvas, useStackCapture, stackHash)
    teams/       TeamsScreen, TeamEditorScreen, TeamPicker, data.js
    templates/   TemplatesScreen (Home), StreamDetailScreen (stream hub),
                 TemplateEditorScreen, data.js, logos.js

  components/    ui/ (cross-feature primitives), scoreboards/, overlays/ (+ catalog.js),
                 ScoreboardPreview.js
  theme/         ThemeContext.js
  navigation/    AppNavigator.js
  utils/         preferences.js, secureStorage.js  (cross-feature key/value stores)
```

**Rules of thumb:**
- A new screen and the data, hooks, and feature-private components it needs live together under `src/features/<feature>/`.
- The per-feature data wrapper is `data.js` (one per feature that owns a table). Imports the Supabase client from `../auth/supabase`.
- Cross-feature imports (`../streaming/platforms` from `templates/`) are allowed but a smell — if you find yourself reaching across features often, the boundary is probably wrong. Consider whether the imported thing belongs in `components/`, `utils/`, or `theme/` instead.
- `components/ui/` is the only directory for cross-feature presentational components. Anything streaming-specific (e.g. `StreamStatusIndicator`) lives in `features/streaming/`, not `components/`.
- `__tests__/scoring/padel.test.js` imports from `src/features/streaming/scoring/padel` — the test path mirrors the source path.

### JS ↔ native bridge

`src/features/streaming/StreamingBridge.js` is the single JS-side interface to native streaming. It wraps `NativeModules.StreamingModule` plus a `NativeEventEmitter`. The hook `src/features/streaming/useStreaming.js` consumes those events and exposes `{ status, bitrate, duration, error, thermalThrottle, startPreview, startStream, stopStream, updateOverlay }`.

The native module exposes the same surface on both platforms:
- Methods: `startPreview()` (iOS only — Android starts capture inside `startStream`), `startStream(rtmpUrl, w, h, fps, vBitrate, audioSR, audioBitrate)`, `stopStream()`, `updateOverlay(base64Png)`, `setOverlayVisible(bool)`.
- Events (event names are identical across platforms — keep them in sync if adding new ones): `onStreamConnected`, `onStreamDisconnected`, `onStreamReconnecting`, `onStreamError`, `onBitrateUpdate`, `onThermalThrottle`.

Native implementations:
- **iOS** (`ios/StreamingModule.swift`): AVFoundation `AVCaptureSession` → `AVCaptureVideoDataOutput` delegate composites overlay via `CISourceOverCompositing`, then feeds frames to **HaishinKit** (`RTMPConnection` + `RTMPStream`, H.264 via VideoToolbox).
- **Android** (`android/app/src/main/java/com/padelscoreboard/streaming/StreamingModule.kt`): **RootEncoder** (`com.github.pedroSG94.RootEncoder`) `GenericCamera2` plus an `ImageObjectFilterRender` GL filter for the overlay. Camera2 + MediaCodec.

### Camera preview component

`src/features/streaming/StreamScreen.js` mounts `requireNativeComponent('CameraPreview')`, backed by:
- iOS: `CameraPreviewManager.swift` registers a `CameraPreviewView` (UIView wrapping `AVCaptureVideoPreviewLayer`). The streaming module posts a `StreamingSessionReady` `NSNotification` carrying the `AVCaptureSession`; the preview view observes it and attaches its layer. **The preview view does not own the session — the StreamingModule does.**
- Android: `CameraPreviewManager.kt` exposes a `com.pedro.library.view.OpenGlView`. The view manager stores the active surface in a static `currentSurface` field plus an `isSurfaceReady` flag flipped by a `SurfaceHolder.Callback`, and exposes a one-shot `onSurfaceReady` hook. `StreamingModule.startPreview` constructs `GenericCamera2(view, connectChecker)` once, then calls `startPreview()` either immediately (surface already up) or from the ready callback. `startStream` **reuses** that same camera — it only adds the encoder prep (prepareAudio/prepareVideo), GL overlay filter, and `startStream(url)` — so going live doesn't tear down the preview pipeline.

Both platforms now have a true preview-before-stream flow. The Android-only subtlety to remember is the surface-ready race: don't call `startPreview()`/`startStream()` directly from `createViewInstance` — go through `CameraPreviewManager`'s ready hook so the surface is guaranteed live first.

**`GoLiveScreen` is a THREE-PANE PAGER over one camera**: `[Overlays] [Go Live] [Settings]`, opening on the middle. `CameraPreviewView` stays mounted full-bleed at the root under all three, and the side panes ride on a single blurred + dimmed layer whose opacity is interpolated from the pager's scroll offset — so the shot never disappears while the broadcast is set up, and the blur arrives *with* the finger rather than after it. Load-bearing details:

- **The camera must stay IN FLOW** (`camera: {flex: 1}` — see the note in the styles). The pager, the blur and every control are absolutely positioned over it. An absolute camera attaches its `AVCaptureVideoPreviewLayer` at 0×0 and renders black with no error.
- **Pages are sized inline from the measured root width**, and the pager only renders once that width is known: a paged `ScrollView` with zero-width pages snaps to nothing.
- **Opening on LIVE takes BOTH a `contentOffset` and a visibility gate**, because a paged `ScrollView` starts at offset 0 and offset 0 is PREVIEW — the app opened on the placement page and slid to the viewfinder. `contentOffset={{x: PAGE_LIVE * pageW}}` is a starting position rather than a scroll, so no frame exists at 0 to be seen (the width is known by then: the pager is gated on `pageW > 0`), and it is not honoured on every platform, which is why `positioned` also keeps the pager at `opacity: 0` until the `requestAnimationFrame` scroll has landed. The rAF is still needed — the ScrollView must have laid its content out or the offset is applied against a zero-width canvas and silently lands at 0. A frame of camera with no controls is a screen still coming up; a frame of the wrong page is a screen that jumped.
- **LIVE takes none of the blur+scrim** (`sideOpacity` ramps `1-0-1`): it is the viewfinder, and also where graphics are placed against the actual picture — both of which a defocused or dimmed feed would lie about.
- **Anything interpolated from the scroll offset must be a native-driver-animatable prop.** `scrollX` is fed by `Animated.event({useNativeDriver: true})`, so the page dots stretch with `scaleX`, not `width` — interpolating into `width` throws at runtime.
- Sport, game format, orientation, resolution, fps, bitrate, rate control and recording all live on the Settings pane; only Destination and Title are still sheets (one reaches the network, the other holds a keyboard, and neither belongs inside a horizontal pager). The game-format controls come from `formatControls(sport)`, so they stay in step with the sport registry, and what they produce is passed on as `scoringConfig`.
- **Going live is ARM-then-COMMIT**, modelled on Prism Live Studio (the reference the design was taken from). At rest: a wide, centred, **white `READY`** button flanked by two bare glyphs — Overlays ← / Settings →, the only *visible* way into the side panes — and no broadcast card at all, so the pane is a viewfinder and a button. The first tap reveals the **broadcast card** (destination first, title second) and turns the button **red, reading `GO LIVE`**, with **Cancel** centred beneath it. Only that second tap calls `handleGoLive`. Both the word and the colour change, deliberately: red is this screen's "you are live" colour, so the button wears it only while it genuinely is the trigger. Arming stands down on leaving the live pane and on any change to what is about to go out (destination, sport, encode) — the confirmation was for the broadcast as it stood — but there is **no auto-timeout**: the armed state is a review step with a card to read, and a control that vanishes mid-sentence is a worse failure than the accident it guarded against. The one deviation from the reference is the button's radius: it keeps the house soft rectangle (16) rather than the reference's capsule, because `999` is reserved (see Shape and depth).
- **The bottom control panel is a `FrostedPanel` too**, not a flat plate. It was `rgba(8,11,15,0.88)`, which cut the shot off at a hard horizontal line and stopped the bottom third of the screen being a viewfinder at all. Same material as the side panes and the app's sheets, so the picture keeps running under the controls — which is the point of putting them over the camera rather than beside it.
- **The middle pane states nothing the Settings pane already states.** The broadcast card carried a Sport / Format / Quality row, and the viewfinder carried a full **frame guide** (corner ticks, thirds grid, a "16:9 · 1080p" tag marking the encoded crop). Both were removed by request once Settings became a swipe away — the guide was honest about the crop, but it was permanent chrome over the shot. Its geometry hung off the measured root height minus the control panel's height, which is why `panelH` went with it, and the camera rail is anchored to the safe area now rather than to the guide it used to sit beside.

**Viewfinder gestures live in `useCameraGestures`, shared by both camera screens.** Tap to focus, **double tap to flip the camera**, pinch to zoom, and (live screen only) swipe left to open the overlay panel. The double tap makes tap-to-focus wait `DOUBLE_TAP_MS` (220ms) to see whether a second tap is coming — that delay is the point: focusing immediately would pull focus and paint a reticle before *every* flip, on a camera about to be swapped out anyway. Screens that pass no `onDoubleTap` skip the wait entirely. Read the touch coordinates out of the event *before* scheduling the timer; holding the native event across a timeout works right up until RN pools them again. Both screens pulse a dark veil over the preview while the switch happens — a device swap tears the session down and the preview shows torn frames for a moment, so covering it turns a glitch into a transition. The responder **never claims on touch start** — that would swallow every horizontal drag, which is exactly what the Go Live pager needs. It takes over only once a touch has proved itself, via `onMoveShouldSetPanResponderCapture` (capture, because by then the Pressable below or the ScrollView above already owns the gesture): two fingers, or a horizontal travel past `isSwipeLeft`'s threshold when a screen passed `onSwipeLeft`. Tap-to-focus is therefore a `<Pressable>` calling `gestures.focusAtEvent`, not the responder's release. `isSwipeLeft` is exported so that rule is testable without a renderer.

Go Live's overlay picks are held in a `useOverlayStack({staged: false})` and passed out as `overlays` in the stream params — a quick start used to hard-code `overlays: []`, so the only way to put a graphic on air was to open the manager while already broadcasting. The stack is filtered when the sport changes, since the catalog is sport-tagged.

**The Overlays pane IS the library, and placement happens on the shot.** It used to be `OverlayManager` (layer list + inspector) with an "Add overlay" button opening `OverlayLibrarySheet` on top — so the graphics themselves were two taps behind a menu and the pane's first impression was an empty list. It is now two steps:
- **`OverlayPicker`** — the whole catalog as a windowed grid, grouped by category, tap to add and tap again to remove. It shares its tile with the library sheet (`OverlayTile`, which takes a flat colour map rather than reading `useTheme()`, because the pane is fixed viewfinder dark and the sheet is themed).
- **`OverlayPlacementEditor`** — the drag/pinch placement pass, rendered IN PLACE on the LIVE pane over the running camera preview (see below). Layers are laid out by `renderOverlayInstance` / `placeStyle` / `framePadding` **exported from `OverlayStackCanvas`**, so the editor and the burned PNG cannot disagree — never reimplement that placement locally. One finger drags, two pinch, a tap selects; the box with corner ticks — shown only while something is selected — is the encoded frame, which is not the phone's aspect and is the whole reason a graphic can look placed and still miss the picture.

**PREVIEW IS A PAGE, NOT A MODAL — and that is the whole point of it.** It was a transparent `Modal` opened by the pane's own button, which stacked it on the grid it came from: forty tiles, the category chips and the pane's blurred backdrop all reading through its dim, over the very shot the step exists to judge a graphic against. As `PAGE_PREVIEW` (index 0) it continues the same left-to-right movement instead of interrupting it — WHICH graphics, then WHERE they sit, then the shot itself — and it costs nothing to leave, because the swipe back *is* the way out. There is no Done and no apply. Consequences worth keeping straight:

- **It draws no background of its own.** No blur (`sideOpacity` is 0 there), no pane scrim, and the editor's root has no `backgroundColor` — the camera the screen already runs full-bleed IS the page's background.
- **The dim has the picture cut out of it.** Four `dim` bands tile the page *around* the broadcast frame, laid out in page coordinates from the measured stage (`frameLeft`/`frameTop`), rather than one scrim over everything. Inside the box the feed is untouched, because a dimmed shot misreports a graphic's contrast against it, which is the single judgement the page is for; outside it, the chrome still gets a ground to be legible on over a bright court. The bands are drawn FIRST so the header and inspector sit on top of them, and only once `frameW > 0`.
- **The art is armed, not always mounted.** A page is mounted whether or not it is looked at, and these layers are full-frame — several SVG documents for a full stack. `previewArmed` flips on the pager's first drag (`onScrollBeginDrag`) or first `goToPage`, and stays on: one call per gesture, never per frame. Watching `scrollX` from JS instead would bridge a value every frame of every swipe, which is exactly the cost the native driver is there to avoid. Arming on the first *drag* rather than on arrival at Overlays is what keeps the page from ever being caught rendering while it is on screen.
- **The floating tab bar draws over the pane** and the editor cannot see it, so `GoLiveScreen` passes `bottomInset={TAB_BAR_SPACE}` and the chrome clears that band itself.
- **The Overlays pane's "Preview & position" button goes to the same page the next swipe does** (`goToPage(PAGE_PREVIEW)`). A button and a gesture that landed somewhere different would be two ways forward, not one.

**Being a page put the placement gesture in competition with the pager, and both halves of that had to be fixed.** A sideways drag on a graphic and a swipe to the next page are the same gesture, and the native scroll view wins by default:

- **The editor holds the pager still for the length of a placement touch** (`onGestureActive` → `holdPager` → `pagerRef.setNativeProps({scrollEnabled})`). Taken at GRANT, before any movement, so the pan recogniser never starts; given back in `finish()`, which release and terminate both run through, plus an unmount guard in the editor — a path that forgets it leaves a page nobody can swipe off. Imperative rather than a state flip because it is per-touch, and re-rendering this screen twice a drag is a cost the gesture would feel. The consequence is intended: touching a graphic commits to placing it, and the way to turn the page is a swipe starting anywhere else — which is the whole frame minus the art.
- **`onPanResponderTerminate` no longer commits.** It used to, so a stolen gesture kept what the finger had done rather than snapping back — right when the only thief was a modal dismiss or an incoming call. Inside a pager the usual thief is the page turn, and committing wrote a page swipe into the stack as a move: swiping away from a graphic turned the page AND dragged the board off the side of the frame. Release commits; terminate resets.

**What was placed on Preview is shown on the LIVE pane too** (`stagedBox` + an `OverlayStackCanvas` as the pane's FIRST child). Placing a board and swiping back to a bare viewfinder left the operator taking the last page's word for it, and the graphics only appeared once the broadcast was already out. Three things make it honest:

- **The frame is fitted to what can be SEEN, not to the screen.** The encoded picture is 16:9 or 9:16 while the screen is ~19.5:9, so what goes out is a box, not the screen. Sized against the full root and centred there, that box ran from under the status bar to behind the control panel and the tab bar — so a graphic placed low in the frame, which is where a scoreboard usually goes, was hidden behind the GO LIVE button on the one screen meant to show it. `stagedBox` fits the aspect into the band between the safe area and the measured top of the panel and centres it there: a smaller picture, whole, rather than a full-size one with its most-used edge cut off. It no longer maps 1:1 onto the camera's centre crop, which is the trade — this is a monitor of what goes out, and one that clips the lower third is not a monitor. The Preview page, whose job IS judging a graphic against the real shot, keeps the untouched fit. `panelH` is measured, never assumed: the panel grows when the button arms and the broadcast card appears, when the PRO strip opens, and is a different shape again held sideways.
- **The box computes its own `left`/`top` rather than being flex-centred.** Centring it inside the LIVE pane was tried and silently top-aligned: every other child of that pane is absolutely positioned, so what the pane's own height resolves to is not something this can depend on.
- **It renders first in the pane and is never interactive**, so every control paints over it (a button the operator needs must never end up behind a title card) and the focus/zoom surface still gets the whole screen. No border, ticks or crop tag — the frame guide that used to live here was removed as permanent chrome; this puts back only the part that is content.
- **Both off-air previews build their context from one place**, `usePreviewContext` (exported from `OverlayStackCanvas`): triggered graphics fired, `tick` pinned, keyed on the SET of catalog ids so a drag does not hand every layer a fresh context mid-gesture. What Preview shows and what the viewfinder shows have to be the same claim about what is going out. Nothing renders until something has been added, so a cold start pays nothing.

**PLACEMENT IS A MODE, AND THE MODE OWNS THE BOTTOM PANEL.** The graphics are drawn on the shot at all times — that is the monitor above — but they are only *touchable* once **EDIT** is tapped on the camera rail, under PRO (`editing` in `GoLiveScreen`, `editable` on the editor). Two problems went away with one switch:

- **Framing stopped picking things up.** Every layer was a live touch target over the viewfinder, so a tap-to-focus on a court behind a scoreboard grabbed the scoreboard. Out of edit mode `PlacementLayer` renders `pointerEvents="none"` and binds no pan handlers, so the whole screen is the camera's again.
- **The screen stopped carrying two control surfaces at once.** The layer controls used to FLOAT over the bottom panel, which meant that at the moment of an edit there were two stacked panels over the shot — the upper one holding a live GO LIVE button under the thumb dragging a board. In edit mode the panel shows the **inspector instead of** the readiness strip, the broadcast card, Overlays/READY/Settings and Cancel. One panel, one job.

Supporting rules:
- **The inspector is one component with two homes** — `OverlayInspector`, exported from `OverlayPlacementEditor` alongside `useOverlayScaleCap`. Floated (the default, `inspector` prop) it appears with a selection and its Done deselects; **docked** (`docked`, what Go Live passes) it renders *with no selection too*, as a hint with its buttons spent, because the panel's height is what `stagedBox` subtracts and a panel that grew when a graphic was tapped would move the picture out from under the finger that tapped it. Docked, Done ends the whole mode.
- **The size ceiling is measured once and read twice.** The editor reports each layer's layout up (`onMeasure`); the host feeds it to its own `useOverlayScaleCap` so the docked stepper and the pinch cap at the same number. Two ceilings from two measurements is how a stepper and a pinch end up disagreeing about what fits.
- **Entering with exactly one graphic selects it**; with several, the choice is real and the hint asks for it. The Overlays pane's "Place on the shot" enters the mode as well as turning the page — it says *place*, so it may not land on a frozen viewfinder. Arming stands down whenever `editing` changes, since edit mode takes the panel the armed card and Cancel live in.
- **The mode CLEARS THE SCREEN.** While `editing` is on there is no pager (`scrollEnabled={!editing}`), no page dots, no Advanced button, no camera rail and no PRO strip (`beginEditing` closes it rather than hiding it, since the button that would reopen it goes with the rail). All of that is chrome for setting the BROADCAST up, and all of it sits over the picture the graphic is being judged against. The way out is the inspector's Done — a labelled control in the panel the operator is already reading, not another glyph over the frame — so the rail's EDIT button is a way IN only, and `editing` is always false wherever it renders. `holdPager` has to read the mode too (through a ref, to stay referentially stable for the editor): it hands scrolling back at the end of every touch, which would have quietly unlocked the pager after the first drag.
- **The mode ENDS WITH THE PANE** (`page !== PAGE_LIVE → endEditing()`). It hands the viewfinder's own panel to a graphic, so it means nothing anywhere else, and leaving it on was its own bug: add a board on the Overlays pane, swipe back, and the middle pane opened on the layer inspector instead of on READY — the mode outliving the visit that started it. Same rule the arm follows, for the same reason. "Place on the shot" is unaffected: it sets the page and the mode in one batch, so `page` is already LIVE by the time the effect runs.

**The inspector and the hint share a fixed-height slot** (`inspectorSlot`). The stage is whatever is left over, so a taller panel replacing a one-line hint shrank the frame — and the picture in it — by ~50pt at the moment a graphic was tapped. The frame is the one thing on the page that must not move: it is the claim about what a viewer will see.

Two rules inside the editor, both load-bearing:
- **The gesture drives a transform, the store is written once on release.** Writing every touch frame into the stack re-renders the art (an SVG re-parse for the web graphics) on every frame of the drag.
- **The hand-over from transform to committed props runs in a LAYOUT EFFECT, not on release.** A placed layer is drawn by two things that do not flush together: the gesture transform (`pan`/`zoom` — a plain Animated.Value, so `setValue` hits the view immediately via `setNativeProps`) and the committed geometry (`left`/`top` percentages plus the art's width, which bakes `scaleOf(inst)` — React props that only exist after the store re-renders the component). Zeroing the transform on release landed a frame early: for that frame the layer had no offset and no new position, so it snapped back to where the drag started and only then jumped to where it was dropped, by exactly the distance dragged. The transform is now held (`settling`) until the committed props arrive and zeroed in a `useLayoutEffect` keyed on `inst` — whose identity changes on every patch, since `patchInstance` spreads a new object — so both updates reach native in one commit. Layout, never a passive effect: a passive one runs after paint and shows the double offset for a frame, the same bug mirrored. A new touch inside that window clears the flag, so a pending hand-over can never zero the transform under a finger.
- **The commit maths lives in `overlayPosition.commitPlacement`**, pure and tested (`__tests__/overlays/overlayPlacement.test.js`). RN scales a view about its CENTRE, so the centre is tracked through the pinch and converted back to the top-left corner `isFreePosition` stores; the clamped scale, not the raw pinch ratio, is what the centre maths must use. A tap that moved nothing commits nothing — converting an anchor to a free position for free would lose the anchor's edge-hugging.
- **Growth stops at the frame, not at `MAX_OVERLAY_SCALE`.** The pinch ran to a flat 200% however wide the art already was, so a half-frame board grew to a frame and a half and hung out of the picture — and the position clamp had nothing to say about it, because a layer wider than the frame is `clampFreePosition`'s deliberate "cover one edge or the other" case. `fitScale` works the ceiling out from what the layer MEASURED (natural size recovered from size ÷ scale, so the answer is the same at any scale, which is what lets the inspector read it off a stale layout), and the pinch takes it once at grant while `clampScale`'s optional `max` applies it to the −/+ stepper and to whether "+" is spent. It never returns below 100% or below the scale it is handed: a full-bleed card must still sit at its own size, and a stack saved oversized must not shrink under the finger that touched it. Anchored layers are capped inside `framePadding`; dragged and `layout` ones against the frame edge itself.
- **A RESIZE IS A PLACEMENT, so −/+ goes through `stepPlacement`, not through `scale`.** Capping the size is only half of staying in frame: a dragged layer is stored as its TOP-LEFT corner and the art grows right and down from it, so a board parked near an edge was walked out of the broadcast one tap at a time while every size check passed. The stepper now grows about the CENTRE and re-clamps the corner against the new size — the same `commitPlacement` the pinch commits through, so the two controls cannot disagree — and returns null rather than a no-op patch when the scale is already at its limit. Anchored layers are the exception and get `{scale}` alone: the compositor flex-aligns them, so a bigger one re-hugs its edge by itself, and writing coordinates would trade that away for a fixed corner.

Everything the editor writes is `position`/`scale` on the same instances `buildStreamParams` passes as `overlays`, and `StreamScreen` seeds its own staged stack from them verbatim — so what was dragged is what gets burned, with no apply step. Note the consequence of the pane change: per-layer FIELD and COLOUR editing (custom text, themes, colour slots) is no longer reachable before going live from Go Live — it lives on the live screen's overlay manager and in the template editor.

**Android runtime permissions** (CAMERA, RECORD_AUDIO) are dangerous and must be requested before any of the above. `src/features/streaming/permissions.js` exposes `ensureStreamPermissions()` (no-op on iOS); `StreamScreen` calls it on mount before `startPreview` and again in `handleStart` before `startStream`. Without the grant, `prepareVideo()` returns `false` and surfaces as "Failed to prepare encoder".

### Scoring engines (multi-sport)

Scoring lives in `src/features/streaming/scoring/`. Two pure-function engines share one contract (`createInitialState`, `defaultConfig`, `displayPoints`, `awardPoint`, `getMatchEvent`, `getCriticalPoint`):
- `tennisStyle` (re-exports the canonical `padel` engine) — games/sets/deuce/tiebreak; used by **padel, tennis**.
- `rallyPoint` — first-to-N win-by-2 best-of-games; used by **badminton, pickleball, table tennis**. (Note: its `setsA/setsB` mean "games won" and `gamesA/gamesB` stay 0, kept so the state shape matches tennis-style.)

`index.js` is the **sport registry** (`SPORTS` map → engine + config + display meta) plus `toBoard()`, which normalises any engine's state into one sport-neutral board model the scoreboards render. `useMatchScore({sport, ...configOverrides})` is the single hook (undo/redo, lastEvent, criticalPoint); there is no `usePadelScore` anymore. Tests mirror source paths: `__tests__/scoring/{padel,tennisStyle,rallyPoint}.test.js`.

**The rules track the web** (`OBScoreboard_Frontend/packages/scoreboard-core`) — that repo is the reference implementation, so check the matching `src/sports/*.ts` before changing a rule here. The parity points that are easy to get wrong:

- **Nothing about a format is hardcoded.** Tennis-style takes `firstToGames` (4/6/8/9 — the set length, and therefore where the tiebreak fires) and `tiebreakTo`; rally takes `pointsToWin` and `gamesToWin`. A literal `6` or `30` in scoring code is a bug.
- **Padel has three point modes**, not a golden-point boolean: `pointMode: 'standard' | 'golden' | 'star'` (star = the third deuce becomes a deciding Star Point, tracked via `state.deuceCount`). The legacy `goldenPoint` boolean is still read — persisted `scoring_config` and the `golden_point` column use it — and `defaultConfig` normalises the two into agreement. Read the mode with `pointModeOf(config)`, never `config.goldenPoint` directly.
- **The badminton cap is derived** (`capOffset: 9` → 21 caps at 30, 11 caps at 20) via `resolveCap(config)`, because the cap has to move when `pointsToWin` does. An explicit `cap` overrides it; explicit `cap: null` means no cap.
- **The next game's first serve follows the serve model, not the winner.** `serveMode: 'rally'` (badminton, pickleball) → the game winner serves; `'alternate'` (table tennis) → the opening serve alternates game to game.
- **Match length lives under a DIFFERENT KEY per engine** — `setsToWin` for tennis-style, `gamesToWin` for rally — so `scoringOverrides(params, sport)` routes the editor's one "Best of" control to whichever the sport's engine reads (`matchLengthKey`). Omitting the sport argument silently sends it to `setsToWin`, which is how "Best of 5" used to leave badminton, pickleball and table tennis on their default length with no error.
- **The match-format controls are sport-driven** (`formatControls(sport)` in `scoring/index.js`), mirroring the web's per-sport panels in `lib/_settings/<sport>.tsx`: padel gets Point Mode (standard/golden/**star**), tennis gets tiebreak-vs-advantage set, the rally sports get points-per-game. Add a control there rather than hardcoding a picker in `TemplateEditorScreen` — every control must name a key its own engine already reads, or it renders as a switch that changes nothing (`matchFormat.test.js` guards exactly that).
- **Route params become config through `scoringOverrides(params)`** in `scoring/index.js` — the one place that merges `scoringConfig` with the legacy flat `goldenPoint`/`setsToWin` params. StreamScreen and StreamPreviewScreen each used to hand-assemble that object and drifted apart; add new config keys to `CONFIG_KEYS` instead.

**Two rules are deliberate WEB-PARITY QUIRKS — they are wrong by the sport's rules and must not be "fixed":**
- `countDecidingGame: false` (pickleball) — the web never adds the match-winning game to the tally, so a 2-0 win reads 1-0. Reproduced so both products show the same number on air; the match still ends on the same point with the same winner, so nothing is stranded.
- The alternate opening serve (table tennis) runs **A, A, B, A, B…**, not strict alternation: the web flips a flag that starts `false` while player 1 is already serving, so its first flip lands back on the same side. Mirrored with the same flag in `rallyPoint.finalizeGame`.

Both are asserted as MATCHING in `webBehaviourParity.test.js`, so reverting either fails that suite.

Where mobile and the web still DISAGREE — mobile is correct in each, and `__tests__/scoring/webBehaviourParity.test.js` runs the same rally sequence through both engines to hold the line: it does not count a padel set won in a tiebreak (marked "store parity" in its source), which leaves such a match unable to END — that one is NOT mirrored, deliberately; it registers a padel set won on an advantage point one rally late, because that branch returns before the set-status check; and the tiebreak's opening server differs (mobile follows the game rotation, the web takes it from whoever won the twelfth game).

**When comparing against the web, drive its engines with the config the APP passes, not the package's literal defaults.** The `initial<Sport>State` objects in `packages/scoreboard-core` are NOT what the web runs on: `stores/scoreboard.ts` builds its own literal for every sport and passes `state.<key>`, seeded from the store's defaults and then from `app/(home)/overlay-form.tsx`. Two traps have already been hit:

- Tennis: the package defaults `firstToGames: 6`, but overlay-form passes 7, and the tiebreak point target resolves to it (`tiebreakLegs` decides the set). Using the package default makes the web look like it ends tiebreaks at 6 and produces a false divergence.
- Table tennis: `initialPingPongState` says `bestOfGames: 5`, and mobile copied it — but overlay-form never sets `bestOfGames` for PingPong, so the store's own default of **3** is what reaches a broadcast. Mobile ran table-tennis matches two games long until this was corrected. `sportParity.test.js` now reads that one out of the STORE, not the package.

Tennis got a full rewrite on the web (`5118dbf3`) that renamed its state (`legs`→`games`, `gameModeLegs`→`setMode`, `firstToGames`→`gamesToWinSet`, `tiebreakLegs`→`tiebreakAtGames`) while keeping both spellings alive. The rules did not change, and mobile's clearer naming still maps onto it: mobile's `firstToGames` is the web's `tiebreakLegs` (where the tiebreak fires and the set is won) and mobile's `tiebreakTo` is the web's `firstToGames` (the tiebreak's point target). Do not "fix" that mapping to line the names up. That rewrite also split the break-point wording — tennis now emits `'Break Point'`, padel still emits `'Breakpoint'` — which `notice.breakPointLabel(sport)` mirrors.

**Point display is the web's literal frame values**, not friendly words: deuce reads `40 · 40`, advantage reads `AD` against a **blank** (the web nulls the other cell and calls it a "display artifact"), and the deciding star point replaces both with `★`. `padel.displayPoints` produces exactly those. It used to say "Deuce" and "Ad"/"40", which was invisible while the point never reached a board and became a layout problem the moment it did — these land in ~44px-wide cells.

Missing versus the web: **volleyball** (rally scoring with a decider set + timeouts) and the counter sports (soccer, basketball, GAA, rugby, American football, cricket, darts, pool). Those need scoreboard components as well as engines — the boards in `components/scoreboards/` are all racket-shaped (columns + point pill + serve dot).

### Overlay stack + compositor (non-obvious)

A stream carries a **stack** of overlays, not a single scoreboard. The unified catalog `src/components/overlays/catalog.js` composes the scoreboard registry and the common-graphics registry (`COMMON_OVERLAYS`) into one list, each tagged `category` (scoreboard | lowerThird | sponsor | title), `sports[]`, and `widthFrac`.

- `useOverlayStack({initialStack, staged})` is the store. `staged:false` (Stream Detail hub) edits apply immediately; `staged:true` (live `StreamScreen`) edits stage in **Preview** and `take()` commits to **Program**. Index 0 = front.
- `OverlayManager` is the reusable editor (layer list + inspector + optional composited preview); `OverlayLibrarySheet` is the categorized Add-Overlay UI, and `OverlayPicker` is the same grid embedded in the Go Live pane (both draw `OverlayTile`). `OverlayPlacementEditor` is the drag/pinch placement pass over the camera, and it is a PAGE of the Go Live pager rather than a modal — see the Go Live section above.
- `OverlayStackCanvas` renders the whole **visible** stack into one full-frame 16:9 canvas (each layer positioned inside it), unifying scoreboards (fed live board/score via `context`) and common graphics. `useStackCapture` + `overlayStackHash` capture it once and push via `updateOverlay`.

Burn-in flow: the canvas is rendered into a hidden `react-native-view-shot` `<ViewShot>` → base64 PNG (strip the `data:image/png;base64,` prefix — native wants raw base64) → `StreamingModule.updateOverlay(base64)` → native composites it onto every frame before H.264 encode (CISourceOverCompositing on iOS, GL `ImageObjectFilterRender` on Android). Because the stack canvas is a full 16:9 frame, native uses **"fill" mode** (`setOverlayPosition('fill')`): the legacy 6-point-anchor path scales the PNG to 35% width; `fill` scales it edge-to-edge. Score changes recapture instantly (instant-to-Program); structural/content edits wait for TAKE.

Legacy single-scoreboard streams (no `overlays` in route params) still use the original one-board capture path in `StreamScreen` — both paths coexist, gated by `hasStack`.

**Per-instance overlay customisation** mirrors the web's `OverlayConfig` (`OBScoreboard_Frontend/lib/games.ts` + `lib/overlay-colors.ts`). A CATALOG ITEM declares what an overlay supports; an INSTANCE stores only what the user changed:

- **Colours.** An item carries `defaultColor` / `colorLabels` / `colorGroups` / `colorHiddenByGame`; an instance carries `customColors` with only the overridden slots, so re-theming an overlay in the catalog still reaches streams saved before the change. Merge with `resolveOverlayColors(item, instance)` — never read `customColors` directly. The web-exported SVG arts are raw XML with inline `fill`/`stroke`, so their slots are DERIVED (`deriveColorSlots`, keyed `c1…cN` in order of first appearance, grouped Panels/Text by what they paint) and repainted by string substitution anchored to the `="…"` attribute form. Hand-written boards declare role-named slots instead (`bg`, `cellTop`, `serve`…) because those roles already have meaning — `colorSlotsFor(theme)` in `BroadcastPro`, `colorSlots` in `BroadcastDark`/`BroadcastViolet`.
- **`colorHiddenByGame` is the literal "overlays adjust to the game" hook** — a slot that paints nothing in the current sport is withheld from the editor rather than shown as a control with no effect.
- **Placement.** `position` is EITHER a named anchor (flex-aligned by the compositor, which is what keeps a bar hugging the frame edge whatever height its art works out to) OR a dragged `{x, y}` fraction once the user has placed it by hand. `scale` is independent and multiplies the catalog `widthFrac`. Use `isFreePosition` / `scaleOf` / `clampScale` from `overlayPosition.js`; note `clampScale` must treat `null` as 1, not 0 — `Number(null)` is finite and would otherwise clamp saved data to the minimum.
- **PLACEMENT IS PER ORIENTATION, and nothing may read `inst.position` directly.** A position is a fraction of the broadcast frame and the frame is 16:9 or 9:16, so one pair of numbers means two different places: a board sitting in the lower third of a portrait frame lands mid-picture in a landscape one, on top of whatever else is there, and a width fraction of a 9:16 frame is a third of something 3.2× wider. Arranging a stack in portrait and turning the phone did exactly that to every layer at once. So an instance carries `placements: {landscape: {position, scale}, portrait: {position, scale}}`, and the two are **independent** — arranging one cannot disturb the other, which is the point. Resolve with **`placementOf(instance, orientation, item)`** and write with **`placementPatch(instance, orientation, next)`**, whose `next` must be a COMPLETE `{position, scale}` (resolve, then spread your change over it — a bare scale written into an empty slot would drop the layer back to its default position). Three consequences worth keeping straight:
  - **An orientation never arranged shows the CATALOG DEFAULT**, not the other orientation's numbers. That is the "reset" the operator sees on first rotating, and it is deliberate — copying fractions across shapes is the bug.
  - **Instances saved before this existed** carry a top-level `position`/`scale` and no `placements`; that single arrangement is honoured in BOTH orientations, because it is the only one they have. The top-level pair is now a legacy fallback only — no editor writes it. `migrateOverlayStack` passes instances through untouched and `templates.overlays` is jsonb, so there is no migration.
  - **`overlayStackHash` folds in `placements`.** Hashing only the top-level pair would make every drag and every resize look like a no-op to the capture cache, and none of them would reach the burned frame.
  Every editor is orientation-scoped through the same two helpers: the placement editor (its drag, its pinch, its −/+ and its Reset), the store's `setPlacement`/`setPosition`/`setFreePosition`/`setScale` (which take the orientation as their last argument), and `OverlayManager` on the live screen (via `previewOrientation`).
- **Capabilities.** `item.configs` (`hasCustomTeamNames`, `hasAbbreviateTeamNames`) gates inspector controls, so an overlay never offers a switch that changes nothing. Resolve names through `overlayTeamNames(item, instance, teamA, teamB)` — it applies custom names and abbreviation BEFORE the court swap, so an override always names the team it was typed for.

Anything added to the instance shape must also be folded into `overlayStackHash`, or the capture cache will treat the edit as a no-op and the change will never reach the burned stream. `templates.overlays` is jsonb holding instances wholesale, so new fields need no migration.

**Rendering an exported art is expensive — memoise on VALUES, never on transform identity.** `SvgArt` applies a list of string transforms and hands the result to `SvgXml`, which parses the whole document. Building that transform list inline makes a new array every render, so `SvgArt`'s `useMemo` can never hit: each render re-runs every `replace` over the full art AND gives `SvgXml` a new string to re-parse. `makeWebOverlay` therefore memoises on a key built from the field values and the colour map. Callers that pass `transforms` directly must `useMemo` the array (`WebTierBoard`, `WatchAlongTicker`, `WatchAlongDateTime`, `SubscribePopup` all do) — the live-clock ones re-render every second, so this is the difference between one parse and 60.

Known cost, not yet addressed: `webCatalog.js` statically imports all 43 arts, ~1.8MB of strings resident from startup, of which `colourful.js` alone is 1.3MB because the extraction embedded eight base64 PNGs. Making the arts lazy would need `makeWebOverlay` to take a thunk and expose its colour slots via a getter.

**Boards adapt to the sport through `showPoints`** (set from the board model's `points` — i.e. whether the sport has a separate point tier). `boardCells()` in `components/scoreboards/boardModel.js` is the one place that decides what a fixed-three-cell board's cells mean: tennis-style renders `[set games][current games][40/Ad]`, rally sports render `[game 1][game 2][live points]`. The pad end differs by sport too — rally pads right so finished games fill left-to-right, tennis-style pads left so the live games cell stays next to the point cell.

**Boards with a VARIABLE number of score boxes read `board.cells`, not `board.columns`.** The web drives those boards (the Pickleball family — Snow Blue Tier / Aqua Slate / Red Classic — and the six Badminton boards) straight off its `tennisCurrentScore` array, whose SHAPE differs per sport even though the same three boards are offered to padel, pickleball and ping pong. `toBoard()` reproduces that as `cells` + `boxModel` (`scoring/index.js#scoreCells`):

- `frames` (padel, tennis) — `[finished sets…][current set games][live point]`. `columns` alone can't stand in: it stops at the current set, which is why those boards drew no 15/30/40 at all.
- `perGame` (badminton, pickleball) — one box per game, the last being live.
- `wonAndLive` (table tennis) — exactly TWO boxes, games won then live points, however many games have been played.

Two rules that fall out of this and were each a shipped bug:

- **A decided match has no in-progress column.** Both engines close a match by pushing the deciding set/game onto `setHistory` *and* leaving its final score in the live fields, so `toBoard` must not append the live column when `matchOver` — it repeated the last column otherwise. The badminton boards therefore take `matchOver ? sets : sets.slice(0, -1)`.
- **Reserve columns for the match, but never clip one.** These boards size their viewBox from `bestOf` so they don't re-fit every time a game finishes. The web draws `gameNumber + 1` columns once a match is over and lets the extra overflow (`overflow: visible`); react-native-svg CLIPS to the viewBox, so mobile grows the viewBox instead of dropping the column. A best-of-3 that ran three games used to lose game 3.
- **Reserve from the MATCH, never from the art — and put the reserve in the SCALE, not in the canvas.** The Pickleball family (`PickleballBlue`/`Green`/`Red`) reserved by taking `Math.max` with the width of the exported art: 629 units for Snow Blue Tier, room for about six boxes, where a best-of-3 padel match can only reach four. A quarter of that board's canvas was permanently transparent — invisible on air, and exactly what the placement editor MEASURES, so the selection box, the drag bounds and the size ceiling were all a quarter too big while the board drew a quarter smaller than its `widthFrac` asked for. Those boards now compute **two** widths: `boardModel.reserveCells(boxModel, bestOf, matchOver)` (two boxes for table tennis, `bestOf` for the rally sports, `bestOf + 1` for padel/tennis while the point cell is drawn) fixes `unit`, the px-per-art-unit that must not move mid-match, and the boxes actually DRAWN fix the viewBox and the view. The board grows rightwards as boxes are added, reaching its full `widthFrac` when the match runs the distance, and nothing inside it ever re-fits. Taking the reserve for both — the obvious version — is what left the transparent tail; taking the drawn count for both makes every glyph shrink each time a set finishes. This is a deliberate departure from the web (fixed canvas, boxes overflow it), and `webBoardPorts.test.js` records it per board with `widthFromMatch`.
- **An exported art's viewBox is not automatically its art.** The extractor padded the fullscreen title cards by 12–15% on every side — `title-fullscreen-black-gray` was a 1425×850 canvas around a 1080×588 card — and that dead margin costs the same as above, plus it shrinks the graphic for a given `widthFrac`. Both trimmed ones now sit on the art's own drawing region (its drop-shadow filter region, where it declares one). Before trimming any other art, check WHY the margin is there: several deliberately overflow their viewBox and are clipped by it (the marquee tickers pre-tile their text; `title-fullscreen-green-purple` bleeds soft glows off every edge), and text extents are invisible to a static bbox pass, so an art whose right edge is a left-anchored `<text>` (`youtube-subscribe-1`) measures far narrower than it draws.

`ScoreboardPreview` and the three editing previews build their sample through `sampleScoreContext(sport)` for the same reason — a hand-written board literal previewed every sport as tennis-shaped.

### Adaptive bitrate / thermal handling

Both platforms run a 2-second bitrate monitor while live. If the actual encoder bitrate drops below ~50–60% of target (heuristic for thermal throttle or network choke), they emit `onThermalThrottle` and call into the encoder to drop the target bitrate to 60% of the original. The UI shows a "720p" badge in `StreamStatusIndicator` — note the badge label is hardcoded and doesn't reflect actual resolution, only that throttling kicked in.

### Reconnect

Exponential backoff capped at 30s. iOS uses a `Timer` + `RTMPConnection.connect()` retry; Android uses RootEncoder's built-in `streamClient.reTry`. State is `RECONNECTING` during retries — distinct from `ERROR` (which is terminal until user retries).

### Stream key storage

`src/utils/secureStorage.js` uses `react-native-keychain` with per-platform service IDs (`com.padelscoreboard.streamkey.<platform>`). Keys are stored `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Every platform persists: YouTube/Twitch store the pasted stream key; TikTok stores its full session RTMP URL; Custom RTMP stores the ASSEMBLED URL under `custom` plus its raw parts (`{url, key, name, user, pass}` JSON) under `custom-config` via `src/features/streaming/customRtmp.js` — always go through that helper for custom so the two slots stay in sync. `destination.inspectPlatform` treats any saved key/URL as a ready destination. Keys/URLs are entered through `StreamConfigSheet`, reused by StreamSetupScreen, StreamDestinationsScreen, and the onboarding destination step. Lives in `utils/` (not `features/streaming/`) because both Settings and StreamSetup consume it.

## Coding conventions

### UI primitives — use them

`src/components/ui/` holds the screen-level primitives. **Use them.** Don't reach for raw `<TouchableOpacity>` + `<Text>` when there's a primitive that already does the job — that's how the codebase grew dozens of slightly-different button shapes before the refactor.

| Primitive | When to use |
|---|---|
| `Screen` | Wrap the top of every screen. Applies themed background + landscape safe-area insets. Pass `padded` for 16px horizontal padding. |
| `ScreenHeader` | Standard header: back arrow + centred title + optional right slot (pass `right={...}` for buttons). |
| `Card` | Rounded surface container (Settings sections, list items). `padded={false}` for cards whose children manage their own padding. |
| `SectionLabel` | Uppercase tracked label above a form group. `tone="sub"` for the smaller in-section label. |
| `HelperText` | Subtle one-liner under a section header. |
| `TextField` | Themed `<TextInput>`. Forwards all standard props. Don't set `placeholderTextColor` manually. |
| `Button` | Variants: `primary` (default red CTA), `secondary` (surface + border), `ghost` (no chrome), `danger` (red text), `solid` (custom-coloured, e.g. Google's white). Sizes: `sm`/`md`/`lg`. Pass `loading` for an in-button spinner. |
| `IconButton` | Round icon button used in screen headers. |
| `Chip` + `ChipRow` | Mutually-exclusive toggle groups (resolution, bitrate, platform). `activeColor` overrides the default info-blue when selected. |
| `EmptyState` | Centred title + subtitle + optional children for "nothing here" states. |
| `FrostedPanel` | The **surface** of every modal and sheet: a real blur material plus a tint, so the panel is frosted glass. Drop-in for the panel's outer `<View>` — keep the layout in `style`, delete its `backgroundColor`. Wrap in `Animated.createAnimatedComponent` (at module scope) for panels that fade or slide. Not to be confused with `Backdrop`, which is a screen's own gradient background: this is a surface over content, that is a background under it. |

If a pattern repeats across **two screens**, it belongs in `src/components/ui/`. If it's used in one place, keep it inline as a sub-component below the screen export. **Don't add a primitive for a one-off.**

### Theming

All colour goes through `useTheme()` from `src/theme/ThemeContext.js` (read `palette` off it: `const {palette: t} = useTheme()`). Semantic tokens: `bg`, `surface`, `surfaceAlt`, `surfaceMuted`, `border`, `borderStrong`, `text`, `textMuted`, `textSubtle`, `textFaint`, `accent`, `accentOn`, `accentDeep`, `accentBright`, `info`, `success`, `danger`, `gold`, `inputBg`, `placeholder`, `overlay`, plus depth tokens `gradientFrom`, `gradientTo`, `glow`, `glowSoft`, `elevated`, `hairline`, `shadow`, and the two font tokens `fontFamily` / `fontDisplay`.

The palette is an **azure accent** (`#1C7ED6`) on **blue-tinted cinematic darks** — deliberately more premium/broadcast than the web's muted `#156289` brand. A warm-olive-neutral, yellow-green-accent variant ("Court Night", `9b14be6`) shipped briefly and was **reverted in full by request**; only the palette was rolled back, the typography scale and layout work from that commit stayed. Rules:

- **The accent is a foreground colour first** — text/icons roughly ten times more often than a fill, so judge any replacement as text on these darks, not as a button. Azure takes white text when filled, so `accentOn` is `#FFFFFF` in both modes; read it from the palette rather than hardcoding, since that has not always held.
- **`danger` must stay unmistakable.** This is a live-broadcast app; nothing in the accent family may drift toward red.

Other rules:

- **Never hardcode hex** in screens or stylesheets. If a new colour is needed, add a token in `ThemeContext.js` so light and dark stay in lockstep.
- The UI primitives already consume `useTheme()`. Screens only need it for screen-specific elements (e.g. a winner-name colour set to `t.success`).
- **`StreamScreen` (the live broadcast screen) intentionally stays dark and unthemed** — a glowing phone makes for poor live video. Every other screen, including `StreamSetupScreen`, is themed via the primitives. The helper text in Settings → Appearance documents the live-screen exception — don't try to "fix" it. Its hardcoded colours are still kept in the house palette by hand.

### Typography

**League Spartan carries the whole app**, one scale, in `src/theme/typography.js` — import `{type}` and spread a preset rather than inventing sizes:

- **League Spartan** (`t.fontFamily`) for anything you read: `body`, `bodyStrong`, `sub`, `subStrong`, `caption`, `label`, `status`, `button*`. Shipped as six STATIC cuts (400–900) instantiated from Google's variable `LeagueSpartan[wght].ttf`, because RN cannot select a weight off a variable axis — Android's `res/font` family binds one FILE per weight and iOS resolves a face by PostScript name. **Inter is still bundled and must stay**: it is no longer the app's face, but exported broadcast overlays ask for it by name and `overlayFonts.test.js` fails if a family an art uses is missing.
- **League Spartan at 800** (`t.fontDisplay`) for titles, names and figures: `hero`, `title`, `heading`, `subheading`, `numeric`. This used to be Barlow Semi Condensed, and the contrast was a *width* contrast — a title and a paragraph differed in proportion, not just size, which is a stronger separator than weight. That was dropped by request in favour of one family everywhere, so **weight is now the only tier separator and it has to keep its distance**: display is 800 against body's 400/500, and the display presets lost the negative tracking that a condensed face needed and a geometric one does not. If the app starts reading flat, this is the first place to look.

- **No half-point sizes and no ad-hoc values.** `fontSize: 13.5` means the scale was bypassed.
- **Body copy is 400/500.** Reserve 700 for titles and the odd emphasised label; when everything is bold, nothing is.
- **`letterSpacing` stays ≤ 0.2** except `type.status` (small uppercase, 0.5). Wide-tracked caps on every section heading is a look this codebase has already been dug out of once.
- Broadcast graphics under `src/components/overlays/` and `src/components/scoreboards/` are **exempt** — heavy weights and wide tracking are what survive video compression on a TV.

`src/theme/fonts.js` wraps `StyleSheet.create` so every text style inherits the body face (swapping the app's face is therefore a one-line change to `FONT_FAMILY`, plus the files), and an explicit `fontFamily` always wins. Only styles that **define** a font (`fontSize` / `fontWeight` / `fontStyle`) get one — a modifier that merely places text (`{textAlign: 'center'}`, `{letterSpacing: 0.5}`) deliberately stays family-less, because modifiers are composed **last** in a style array and would otherwise silently override a display-face style. That regression shipped once: the centred onboarding intro headlines took `styles.centerText` as an override and rendered in Inter while every other step used the condensed face. It must stay the **first import in `index.js`**, before any module that builds styles at import time. Note the trap it replaced: RN's `<Text>` is a function component, so React 19 ignores `Text.defaultProps` — the old global-font hook was a silent no-op. `__tests__/theme/fonts.test.js` guards this.

Adding or changing a font file requires a **native rebuild** (`npx react-native-asset` then `npm run ios` / `npm run android`); Android additionally needs the `res/font/*.xml` family resource, not just the ttf. `fonts.test.js` now guards the body face end to end — every cut present in `assets/fonts`, listed in `UIAppFonts`, and bound to a real file by the Android family resource — because a missing cut does not error, it silently renders the system face.

**BROADCAST GRAPHICS MUST NOT READ THE APP'S FACES.** Nineteen hand-built files under `components/overlays` and `components/scoreboards` imported `FONT_FAMILY` / `FONT_DISPLAY` from `theme/fonts`, which meant changing the app's typography silently restyled burned-in output going to a real audience — and it did, the moment the body face moved to League Spartan. They now pin `BROADCAST_BODY` / `BROADCAST_DISPLAY` from `components/overlays/overlayFonts.js` (still Inter and Barlow Semi Condensed, the faces they always had). `fonts.test.js` fails if any file in those two directories imports from `theme/fonts` again. Family names, not per-weight PostScript names — those files set `fontWeight` themselves, and only a family lets each platform pick the matching cut.

#### Overlay typography

The broadcast graphics are a separate type system from the app UI: the web-exported arts under `src/assets/overlays/` carry the **web's** faces (Sora, Unbounded, Urbanist, Montserrat, Roboto, Bebas Neue, Exo 2, Google Sans Flex, Tomorrow, DIN Condensed, Dubai, MIXIVA), and `assets/fonts/` ships them so mobile matches the web output.

**Why the indirection in `components/overlays/overlayFonts.js`:** the web has a CSS cascade, so `font-family="Sora" font-weight="600"` picks Sora SemiBold out of the family. React Native has no cascade — a font is addressed by ONE name, and react-native-svg passes `font-family` through nearly verbatim. So every one of those arts silently rendered in the system fallback no matter what was bundled. `withOverlayFonts(xml)` collapses family + weight into the single bundled PostScript name (`Sora-SemiBold`) before the art is ever rendered.

- **The file name must equal the PostScript name.** iOS resolves the PostScript name from `UIAppFonts`; Android resolves the *file* name under `assets/fonts/`. They only agree if the two match — `MIXIVA-DUSTY-demo.otf` had to be renamed to `MIXIVA-DUSTYdemo.otf` for exactly this reason, and it would have worked on iOS while silently failing on Android.
- **Weights snap to the nearest bundled one** rather than falling back to the system face: only the weights the arts actually use are shipped, so Urbanist starts at Medium and a request for 400 takes Medium, not Helvetica.
- **Arts that bypass `makeWebOverlay`** (`WatchAlongTicker`, `WatchAlongDateTime`, `SubscribePopup`, `PadelFullScreen`, `WebTierBoard`) call `withOverlayFonts` themselves at module scope. Anything new that renders raw art must do the same or its text reverts to the system font.
- `__tests__/overlays/overlayFonts.test.js` reads the REAL arts and the REAL font directory and fails if any (family, weight) pair an art uses is not shipped — that guard is the point, so don't loosen it when adding an overlay; add the font.

### Shape and depth

- **Buttons and cards are soft rectangles** (radius 10–14). `borderRadius: 999` is reserved for status badges, avatars, crests and dots — things where "pill" or "circle" carries meaning. When everything is a capsule, roundness stops signalling anything.
- **`Card` takes `level={0|1|2}`.** 0 = flush (nested cards, rows), 1 = default, 2 = genuinely lifted, for the single most important thing on a screen. Don't put a level-2 card in a list — that's how the previous design ended up with a shadow on everything and hierarchy from none of it.
- **No coloured glows behind controls.** Depth comes from the surface ramp and the border.
- **Lists should not be uniform.** A list of N identical full-width cards gives a live stream and a stale draft the same weight, which is the single most recognisable "generated UI" tell. Home used to express this by leading with one hero card and collapsing the rest to compact rows; **by request every stream now opens as a full card with its own overlay preview** — seeing what each one puts on air is the point of the band — so the differentiation moved to `Card` `level` instead: a live stream sorts to the front and takes level 2, everything behind it sits at level 1 on the plain surface. Keep some axis of difference; don't hand a whole list level 2.

### Styles live next to screens, not inside them

Every screen has a co-located `<ScreenName>.styles.js`:

```
src/screens/SettingsScreen.js          # logic + JSX
src/screens/SettingsScreen.styles.js   # StyleSheet.create({...}) default export
```

- **Layout only** — paddings, margins, flex, font sizes. **No colours.** Colours come from the theme at render time.
- Default-export a single `StyleSheet.create` call. Don't fragment into named exports.
- If a style is dynamic (depends on a prop or palette token), apply it inline as a second item in a `style={[styles.x, {color: t.text}]}` array.

### Modals — the PANEL is frosted, the backdrop is a plain dim

Every modal and sheet surface is a `<FrostedPanel>`: a real blur material with a tint over it, so the screen behind shows faintly through the panel itself. The backdrop stays an ordinary `t.overlay` dim. That split is the whole design and it is easy to get backwards:

- **Blurring the backdrop too leaves the panel nothing to defocus.** It would be frosting a flat wash, and the panel dissolves into its own backdrop.
- **So `overlay` is deliberately not a blackout** (0.58 dark / 0.45 light). A panel's blur is only visible if there is something behind it worth blurring.
- **Two layers on the panel, not one.** A blur defocuses what is behind; it does not guarantee contrast, and a form of 15pt labels over an arbitrary screen is where that shows. `panelTint` is what the content actually sits on.
- **The tint must be a CHILD, not the panel's `backgroundColor`.** A View's own background paints under its children, which would put the tint beneath the material and do nothing.
- **The clip is its own view.** `overflow: 'hidden'` and an iOS shadow cannot live on the same view, so the panel keeps its shadow and layout while an absolutely-filled child carries the rounded clip and the two material layers — reading the radius back out of the flattened style.

**One blur recipe, shared with the Go Live side panes.** `PANEL_BLUR_AMOUNT` and `panelBlurType` are exported from `FrostedPanel` and imported by `GoLiveScreen`, so "modals look like the panes" cannot quietly stop being true; `panelTint` and the panes' `paneScrim` are the same value for the same reason. It uses the plain `dark`/`light` blur styles, **not** one of UIKit's materials — an earlier pass used `thickMaterial`, the densest there is, which carries so much of its own plate that it hides nearly everything behind it and reads as flat grey. The older styles are a genuine strong defocus: shape and colour still come through, they are just unreadable.

Android skips the blur and takes `panelSolid`, the same split `BlurTabBar` makes: the library's Android path blurs by snapshotting the view tree every frame. `tone="dark"` forces the dark blur regardless of palette, for `StreamScreen`'s sheets over a camera feed.

### Modals — declare every orientation you support

Every `<Modal>` in this app **must** include:

```jsx
supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
```

Most screens rotate freely; only `StreamScreen` is landscape-locked. RN Modal won't present in an orientation that isn't listed (and crashes in release builds if mismatched), so list every orientation the host screen allows. For a modal that only ever appears on `StreamScreen`, the landscape-only list is fine. See `src/features/settings/SettingsScreen.js` for the canonical pattern.

### Data layer

- **Supabase only.** Postgres tables with RLS for structured data, Supabase Storage for files, Supabase Realtime channels for cross-device sync. Never propose Firestore or Cloudflare R2, even if you find them mentioned in the spec PDF — they're aspirational, not the current truth.
- Schema lives in `supabase/migrations/NNNN_*.sql`. Migrations are run by hand in the Supabase SQL Editor. Keep them idempotent (`create table if not exists`, `do $$ if not exists ... end $$`).
- Data access wrappers live **inside their feature folder** as `data.js` (e.g. `src/features/templates/data.js`). Each file owns one table: `rowTo<Entity>` mapping, `list`/`get`/`save`/`delete`, and a `subscribe<Entity>(onChange)` realtime helper that returns an unsubscribe. The Supabase client itself lives in `src/features/auth/supabase.js` because auth owns the session.
- The `templates` table doubles as the **stream** entity (no separate `streams` table). Migration `0007_overlay_stack.sql` added `status` (draft/live/previous), `description`, `overlays` jsonb (the overlay STACK: `{instanceId, catalogId, category, position, theme, visible, fields}[]`), and `scoring_config` jsonb (sport-driven). The legacy `scoreboard_id`/`overlay_position`/`golden_point`/`sets_to_win` columns are kept and mirrored for the legacy live path; `data.js` synthesises a one-element stack from them when a row predates the backfill.

### React patterns

- Reusable components consume `useTheme()` themselves; screens shouldn't pass the palette down as props.
- Keep screens lean. Tight sub-components (form sections, list rows) belong **in the same file** unless they're reused — splitting too early creates more files than insight.
- `useCallback`/`useMemo` only when the dependency is referentially unstable (passed to a memoised child, used in a `useEffect` dep array). Don't memoise everything.
- Prefer destructured `route?.params` reads at the top of the screen with sane defaults, not deep-link parsing scattered through callbacks.

## Repo gotchas

- **`App.js` is the only app entry point** (`index.js` imports it). The RN template's `App.tsx` and its render-the-whole-app `__tests__/App.test.tsx` were deleted — don't recreate them. Jest can't render `App.js` anyway: its import graph touches native modules at module scope (`StreamingBridge`'s `NativeEventEmitter`, google-signin, keychain) plus untransformed ESM (`@supabase/supabase-js`). Test pure modules instead (see `__tests__/scoring/`, `__tests__/onboarding/profile.test.js` — the latter shows the jest.mock pattern for AsyncStorage + a `data.js`).
- **iOS native sources live in `ios/`, not `ios/PadelScoreboard/`:** `StreamingModule.{swift,m}` and `CameraPreviewManager.{swift,m}` are at the `ios/` root — the Xcode group references them with bare `path = StreamingModule.swift` (no folder prefix), which resolves against the project root. Only the **bridging header** lives inside `ios/PadelScoreboard/` (per `SWIFT_OBJC_BRIDGING_HEADER` build setting). If a duplicate ever reappears at `ios/PadelScoreboard/StreamingModule.swift`, it's dead — delete it.
- **New Arch is on** (`RCTNewArchEnabled=true` in `Info.plist`). Native modules use the legacy `RCTBridgeModule` / `RCT_EXTERN_MODULE` interop, which works under New Arch but means turbo-module codegen is not in play here.
- **react-navigation must stay v7+ while react-native-screens is v4.** The app shipped for a while on native-stack 6 + screens 4.24 — a pairing Software Mansion doesn't support — and the symptom was vicious: `navigation.navigate('Stream')` committed the ROUTE, the screen's JS mounted and even started streaming, but the native push never presented, leaving the previous screen visible and interactive (release build on device only; debug and simulator masked it). If a pushed screen ever "doesn't appear" again, check this pairing before debugging app code.
- **Per-screen orientation:** orientation is coordinated in three places — iOS `Info.plist` `UISupportedInterfaceOrientations` lists every orientation the app can ever present (portrait + both landscapes on iPhone, all four on iPad); Android `MainActivity` has `screenOrientation="portrait"` as the launch default; `AppNavigator` sets `orientation: 'portrait'` in default `screenOptions`, with `Stream` overriding to `'landscape'` (derived from the stream's own encoded frame size) via per-screen options. **On iOS the thing that actually rotates the device is `AppDelegate.orientationLock`**, driven from JS by `StreamingModule.lockOrientation` — *not* the native-stack option. That was measured: with the AppDelegate override removed, the live screen stayed at `interfaceOrientation .portrait` while the navigator asked for landscape, because RN's root view controller doesn't forward `supportedInterfaceOrientations` to the screen underneath it. Keep the navigator option in step anyway (Android relies on it), but don't expect it to rotate iOS on its own.

  **The go-live rotation is SEQUENCED — push in portrait, rotate after the transition ends — and the sequence is load-bearing.** Every other ordering was shipped and measured failing on device:
  - *Rotating during the push* (App.js's state listener locked landscape the moment the route changed): push transition + rotation + camera hand-over piled onto one main-thread window → a **9-second main-thread freeze** (probe timestamps: nothing ran on main between lock+0.00s and lock+9.01s).
  - *Rotating before navigating* (GoLive awaited the lock, then pushed): hits a react-native-screens/Fabric sizing bug — **a screen freshly pushed into an already-landscape app gets portrait layout dimensions**; the native RNSScreen is full-screen but the React content renders as a portrait-shaped column.
  - *Rotating an already-mounted screen* is the one path that provably works — every mounted screen relaid out perfectly in all of the above runs.

  So the flow is: GO LIVE pushes `Stream` in portrait like any other navigation, and **`StreamScreen` locks its own orientation in a `navigation.addListener('transitionEnd')` effect** (with an 800ms timeout fallback for animation-less entries). Supporting rules:
  - Native rotates only by walking the VC chain calling `setNeedsUpdateOfSupportedInterfaceOrientations` in a retry loop until the scene reports the new orientation. **Never `requestGeometryUpdate`** — it moves scene geometry directly and can leave a landscape scene over a portrait-framed window (measured: landscape screen clipped at 1170px, the portrait width).
  - `lockOrientation` resolves its promise only after the orientation report flips **plus a 0.5s settle delay** — the report flips at the *start* of UIKit's rotation animation, and work started during the animation tail misbehaves (a push issued then is silently swallowed).
  - `App.js`'s navigation-state listener only returns the app to portrait when the current route is NOT a live screen; it must never lock landscape (that's the mid-transition rotation above).

  **The system rotation lock does not affect how this app WORKS, but it is now explained to the user, carefully.** `useDeviceOrientation` reads the raw accelerometer on both platforms (`UIDevice.orientationDidChangeNotification` on iOS, `OrientationEventListener` on Android — both report through the lock, as their own comments state), and `StreamScreen` rotates via an app-level supported-orientations override, which the lock does not gate either. So the Go Live screen's `holdNotice` leads with what the turn actually DID — "Landscape · 16:9, your broadcast follows how you hold the phone, this screen stays portrait", or, when the format is pinned, that turning the phone changes nothing and where to change it. Silence after a deliberate physical action reads as a fault.

  **The lock itself is then named on a second line, and `StreamingBridge.isRotationLocked()` returns THREE answers because only two are honest on one platform.** Android reads `Settings.System.ACCELEROMETER_ROTATION` and gets a real `true`/`false`. iOS resolves `null`: the Control Centre lock has no public API, and the usual inference — device orientation versus interface orientation — cannot work here because the navigator pins every screen but the live one to portrait, so the interface never follows the device whatever the lock is doing. A caller that collapses `null` to `false` tells a locked user their lock is off; one that collapses it to `true` sends every iOS user to a setting they may never have touched. So the copy differs: Android states it ("Auto-rotate is locked in your device settings"), iOS asks it ("Screen did not turn? Check auto-rotate in your device settings"). Never assert the lock's state from a platform that cannot read it.

  **The Go Live viewfinder DOES NOT ROTATE, by request.** Turning the phone spins the icon-only controls to stay upright and changes nothing else — what the iOS Camera app and Prism do. A version that reflowed the whole screen (right-hand console, rail crossing sides, capped pane columns) was built and reverted: rotating a viewfinder moves the shutter out from under the thumb already on it, re-lays the preview mid-composition, and turns a stable frame into a moving one exactly when the operator is trying to hold it still. `useAnimatedRotation` springs the glyphs between quarter-turns on the native driver — as a NUMBER of turns, not by interpolating `'90deg'` to `'-90deg'`, which would take the long way round through zero and spin a half-circle for a 180° flip. Text stays put: a word rotated 90° is unreadable in the time anyone gives it. The two rail labels (`1×`, `PRO`) are the exception — two glyphs wide reads fine at any angle.

  **What a sideways hold DOES change is the bottom panel's arrangement** (`sideways = device.isLandscape` in `GoLiveScreen`). The window stays portrait and nothing changes sides — the primary is still under the thumb that was already on it — but a landscape hold means framing a wide shot on a tall screen, and the stacked panel (status line → card → chips → button → Cancel) takes a third of that frame. So while the hold is sideways:
  - **The panel goes two-column** — the FACTS on the left (readiness strip, then the fact chips lifted out of the card), the CARD on the right (destination + title). Roughly half the height for the same information. The pieces (`readinessStrip`, `destinationRow`, `titleRow`, `factChips`) are built once above the return and *placed* by each arrangement, so the two can't drift apart.
  - **The primary drops its word for an upright glyph** and becomes a 76×60 square instead of a 190pt bar (`primaryLand`). The `Radio`/`Globe` glyph counter-rotates with `glyphRot` like every other one on the screen; state is carried by the fill alone — white at rest, red armed, amber unconfigured — which is what the eye reads on that button first anyway. `ctaLabel` and the accessibility label are unchanged, so nothing about the ARM-then-COMMIT contract moves.
  - Cancel stays where it is, centred under the button. It is the way out of an armed state, and a word small enough to read at a glance is a better exit than a second glyph the operator has to interpret.

  To add a new always-landscape screen, copy the `Stream` per-screen `options` and the transitionEnd lock effect from `StreamScreen`; to lock something portrait-only, rely on the default. Adding a new orientation anywhere requires updating all three places.
- **`NSAllowsArbitraryLoads=true`** is set because RTMP ingest URLs are plain TCP. Don't remove it.
