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

**When comparing against the web, drive its engines with the config the APP passes, not the package's literal defaults.** Tennis is the trap: `packages/scoreboard-core` defaults `firstToGames: 6`, but `app/(home)/overlay-form.tsx` passes 7, and `applyTiebreakerPoint` reads `firstToGames` as the TIEBREAK POINT TARGET (`tiebreakLegs` decides the set). Using the package default makes the web look like it ends tiebreaks at 6 and produces a false divergence — that mistake was made once already.

Missing versus the web: **volleyball** (rally scoring with a decider set + timeouts) and the counter sports (soccer, basketball, GAA, rugby, American football, cricket, darts, pool). Those need scoreboard components as well as engines — the boards in `components/scoreboards/` are all racket-shaped (columns + point pill + serve dot).

### Overlay stack + compositor (non-obvious)

A stream carries a **stack** of overlays, not a single scoreboard. The unified catalog `src/components/overlays/catalog.js` composes the scoreboard registry and the common-graphics registry (`COMMON_OVERLAYS`) into one list, each tagged `category` (scoreboard | lowerThird | sponsor | title), `sports[]`, and `widthFrac`.

- `useOverlayStack({initialStack, staged})` is the store. `staged:false` (Stream Detail hub) edits apply immediately; `staged:true` (live `StreamScreen`) edits stage in **Preview** and `take()` commits to **Program**. Index 0 = front.
- `OverlayManager` is the reusable editor (layer list + inspector + optional composited preview); `OverlayLibrarySheet` is the categorized Add-Overlay UI.
- `OverlayStackCanvas` renders the whole **visible** stack into one full-frame 16:9 canvas (each layer positioned inside it), unifying scoreboards (fed live board/score via `context`) and common graphics. `useStackCapture` + `overlayStackHash` capture it once and push via `updateOverlay`.

Burn-in flow: the canvas is rendered into a hidden `react-native-view-shot` `<ViewShot>` → base64 PNG (strip the `data:image/png;base64,` prefix — native wants raw base64) → `StreamingModule.updateOverlay(base64)` → native composites it onto every frame before H.264 encode (CISourceOverCompositing on iOS, GL `ImageObjectFilterRender` on Android). Because the stack canvas is a full 16:9 frame, native uses **"fill" mode** (`setOverlayPosition('fill')`): the legacy 6-point-anchor path scales the PNG to 35% width; `fill` scales it edge-to-edge. Score changes recapture instantly (instant-to-Program); structural/content edits wait for TAKE.

Legacy single-scoreboard streams (no `overlays` in route params) still use the original one-board capture path in `StreamScreen` — both paths coexist, gated by `hasStack`.

**Per-instance overlay customisation** mirrors the web's `OverlayConfig` (`OBScoreboard_Frontend/lib/games.ts` + `lib/overlay-colors.ts`). A CATALOG ITEM declares what an overlay supports; an INSTANCE stores only what the user changed:

- **Colours.** An item carries `defaultColor` / `colorLabels` / `colorGroups` / `colorHiddenByGame`; an instance carries `customColors` with only the overridden slots, so re-theming an overlay in the catalog still reaches streams saved before the change. Merge with `resolveOverlayColors(item, instance)` — never read `customColors` directly. The web-exported SVG arts are raw XML with inline `fill`/`stroke`, so their slots are DERIVED (`deriveColorSlots`, keyed `c1…cN` in order of first appearance, grouped Panels/Text by what they paint) and repainted by string substitution anchored to the `="…"` attribute form. Hand-written boards declare role-named slots instead (`bg`, `cellTop`, `serve`…) because those roles already have meaning — `colorSlotsFor(theme)` in `BroadcastPro`, `colorSlots` in `BroadcastDark`/`BroadcastViolet`.
- **`colorHiddenByGame` is the literal "overlays adjust to the game" hook** — a slot that paints nothing in the current sport is withheld from the editor rather than shown as a control with no effect.
- **Placement.** `position` is EITHER a named anchor (flex-aligned by the compositor, which is what keeps a bar hugging the frame edge whatever height its art works out to) OR a dragged `{x, y}` fraction once the user has placed it by hand. `scale` is independent and multiplies the catalog `widthFrac`. Use `isFreePosition` / `scaleOf` / `clampScale` from `overlayPosition.js`; note `clampScale` must treat `null` as 1, not 0 — `Number(null)` is finite and would otherwise clamp saved data to the minimum.
- **Capabilities.** `item.configs` (`hasCustomTeamNames`, `hasAbbreviateTeamNames`) gates inspector controls, so an overlay never offers a switch that changes nothing. Resolve names through `overlayTeamNames(item, instance, teamA, teamB)` — it applies custom names and abbreviation BEFORE the court swap, so an override always names the team it was typed for.

Anything added to the instance shape must also be folded into `overlayStackHash`, or the capture cache will treat the edit as a no-op and the change will never reach the burned stream. `templates.overlays` is jsonb holding instances wholesale, so new fields need no migration.

**Rendering an exported art is expensive — memoise on VALUES, never on transform identity.** `SvgArt` applies a list of string transforms and hands the result to `SvgXml`, which parses the whole document. Building that transform list inline makes a new array every render, so `SvgArt`'s `useMemo` can never hit: each render re-runs every `replace` over the full art AND gives `SvgXml` a new string to re-parse. `makeWebOverlay` therefore memoises on a key built from the field values and the colour map. Callers that pass `transforms` directly must `useMemo` the array (`WebTierBoard`, `WatchAlongTicker`, `WatchAlongDateTime`, `SubscribePopup` all do) — the live-clock ones re-render every second, so this is the difference between one parse and 60.

Known cost, not yet addressed: `webCatalog.js` statically imports all 43 arts, ~1.8MB of strings resident from startup, of which `colourful.js` alone is 1.3MB because the extraction embedded eight base64 PNGs. Making the arts lazy would need `makeWebOverlay` to take a thunk and expose its colour slots via a getter.

**Boards adapt to the sport through `showPoints`** (set from the board model's `points` — i.e. whether the sport has a separate point tier). `boardCells()` in `components/scoreboards/boardModel.js` is the one place that decides what a board's three cells mean: tennis-style renders `[set games][current games][40/Ad]`, rally sports render `[game 1][game 2][live points]`. The pad end differs by sport too — rally pads right so finished games fill left-to-right, tennis-style pads left so the live games cell stays next to the point cell.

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

Two faces, one scale, in `src/theme/typography.js` — import `{type}` and spread a preset rather than inventing sizes:

- **Inter** (`t.fontFamily`) for anything you read: `body`, `bodyStrong`, `sub`, `subStrong`, `caption`, `label`, `status`, `button*`.
- **Barlow Semi Condensed** (`t.fontDisplay`) for titles, names and figures: `hero`, `title`, `heading`, `subheading`, `numeric`. The contrast is a *width* contrast — that's the point, so don't "fix" it by using Inter Bold instead.

- **No half-point sizes and no ad-hoc values.** `fontSize: 13.5` means the scale was bypassed.
- **Body copy is 400/500.** Reserve 700 for titles and the odd emphasised label; when everything is bold, nothing is.
- **`letterSpacing` stays ≤ 0.2** except `type.status` (small uppercase, 0.5). Wide-tracked caps on every section heading is a look this codebase has already been dug out of once.
- Broadcast graphics under `src/components/overlays/` and `src/components/scoreboards/` are **exempt** — heavy weights and wide tracking are what survive video compression on a TV.

`src/theme/fonts.js` wraps `StyleSheet.create` so every text style inherits the body face, and an explicit `fontFamily` always wins. Only styles that **define** a font (`fontSize` / `fontWeight` / `fontStyle`) get one — a modifier that merely places text (`{textAlign: 'center'}`, `{letterSpacing: 0.5}`) deliberately stays family-less, because modifiers are composed **last** in a style array and would otherwise silently override a display-face style. That regression shipped once: the centred onboarding intro headlines took `styles.centerText` as an override and rendered in Inter while every other step used the condensed face. It must stay the **first import in `index.js`**, before any module that builds styles at import time. Note the trap it replaced: RN's `<Text>` is a function component, so React 19 ignores `Text.defaultProps` — the old global-font hook was a silent no-op. `__tests__/theme/fonts.test.js` guards this.

Adding or changing a font file requires a **native rebuild** (`npx react-native-asset` then `npm run ios` / `npm run android`); Android additionally needs the `res/font/*.xml` family resource, not just the ttf.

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
- **Lists should not be uniform.** Home leads with one hero card and drops the rest to compact rows; a list of N identical full-width cards gives a live stream and a stale draft the same weight, which is the single most recognisable "generated UI" tell.

### Styles live next to screens, not inside them

Every screen has a co-located `<ScreenName>.styles.js`:

```
src/screens/SettingsScreen.js          # logic + JSX
src/screens/SettingsScreen.styles.js   # StyleSheet.create({...}) default export
```

- **Layout only** — paddings, margins, flex, font sizes. **No colours.** Colours come from the theme at render time.
- Default-export a single `StyleSheet.create` call. Don't fragment into named exports.
- If a style is dynamic (depends on a prop or palette token), apply it inline as a second item in a `style={[styles.x, {color: t.text}]}` array.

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

  To add a new always-landscape screen, copy the `Stream` per-screen `options` and the transitionEnd lock effect from `StreamScreen`; to lock something portrait-only, rely on the default. Adding a new orientation anywhere requires updating all three places.
- **`NSAllowsArbitraryLoads=true`** is set because RTMP ingest URLs are plain TCP. Don't remove it.
