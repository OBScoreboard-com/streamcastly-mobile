# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Padel Scoreboard is a React Native app (RN 0.85, React 19, New Arch enabled) that streams a phone/tablet camera feed via RTMP to YouTube / Twitch / TikTok / custom endpoints, with an on-screen sports scoreboard (padel, pickleball, tennis) burned into the encoded video. The app launches in portrait and supports rotation everywhere except the live `StreamScreen`, which is locked to landscape (broadcasts always go out in landscape).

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

The app is a thin JS/React shell over per-platform native streaming pipelines. Two screens (`StreamSetupScreen` → `StreamScreen`) wired by `@react-navigation/native-stack` in `src/navigation/AppNavigator.js`. The interesting logic lives at the JS↔native boundary.

### Folder layout — feature-based

Code is organised by **feature**, not by file type:

```
src/
  features/
    auth/        AuthContext, supabase, LoginScreen+styles, RegisterScreen+styles
    history/     MatchHistoryScreen+styles, data.js
    settings/    SettingsScreen+styles
    streaming/   StreamScreen, StreamSetupScreen, StreamingBridge, useStreaming,
                 platforms, bandwidthCheck, AudioLevelMeter, StreamStatusIndicator,
                 scoring/ (padel, usePadelScore)
    templates/   TemplatesScreen+styles, TemplateEditorScreen+styles, data.js, logos.js

  components/    ui/ (cross-feature primitives), scoreboards/, ScoreboardPreview.js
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

### Scoreboard overlay flow (non-obvious)

The visible on-screen scoreboard and the overlay burned into the stream are two separate React renders of the same `ScoreboardOverlay` component:

1. JS renders `ScoreboardOverlay` twice — visible on-screen, plus a hidden copy positioned offscreen (`top: -2000`).
2. The hidden one is wrapped in `react-native-view-shot`'s `<ViewShot>`. Whenever score state changes, `viewShotRef.current.capture()` produces a base64 PNG.
3. The PNG is sent to native via `StreamingModule.updateOverlay(base64)`. The base64 prefix `data:image/png;base64,` is stripped before passing — native expects raw base64.
4. Native side composites that PNG onto every captured video frame **before** encoding (CISourceOverCompositing on iOS, GL filter on Android), so the overlay is part of the H.264 stream, not just on screen.

If you change the on-screen scoreboard component, the burned-in overlay updates automatically — they share the component. Don't try to keep separate "preview" and "stream" overlays in sync manually.

### Adaptive bitrate / thermal handling

Both platforms run a 2-second bitrate monitor while live. If the actual encoder bitrate drops below ~50–60% of target (heuristic for thermal throttle or network choke), they emit `onThermalThrottle` and call into the encoder to drop the target bitrate to 60% of the original. The UI shows a "720p" badge in `StreamStatusIndicator` — note the badge label is hardcoded and doesn't reflect actual resolution, only that throttling kicked in.

### Reconnect

Exponential backoff capped at 30s. iOS uses a `Timer` + `RTMPConnection.connect()` retry; Android uses RootEncoder's built-in `streamClient.reTry`. State is `RECONNECTING` during retries — distinct from `ERROR` (which is terminal until user retries).

### Stream key storage

`src/utils/secureStorage.js` uses `react-native-keychain` with per-platform service IDs (`com.padelscoreboard.streamkey.<platform>`). Keys are stored `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. TikTok and "custom" don't store keys — the user pastes a full RTMP URL each time. Lives in `utils/` (not `features/streaming/`) because both Settings and StreamSetup consume it.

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

All colour goes through `useTheme()` from `src/theme/ThemeContext.js`. The palette exposes semantic tokens (`bg`, `surface`, `surfaceAlt`, `surfaceMuted`, `border`, `borderStrong`, `text`, `textMuted`, `textSubtle`, `textFaint`, `accent`, `info`, `success`, `danger`, `inputBg`, `placeholder`, `overlay`).

- **Never hardcode hex** in screens or stylesheets. If a new colour is needed, add a token in `ThemeContext.js` so light and dark stay in lockstep.
- The UI primitives already consume `useTheme()`. Screens only need it for screen-specific elements (e.g. a winner-name colour set to `t.success`).
- **`StreamScreen` (the live broadcast screen) intentionally stays dark and unthemed** — a glowing phone makes for poor live video. Every other screen, including `StreamSetupScreen`, is themed via the primitives. The helper text in Settings → Appearance documents the live-screen exception — don't try to "fix" it.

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

### React patterns

- Reusable components consume `useTheme()` themselves; screens shouldn't pass the palette down as props.
- Keep screens lean. Tight sub-components (form sections, list rows) belong **in the same file** unless they're reused — splitting too early creates more files than insight.
- `useCallback`/`useMemo` only when the dependency is referentially unstable (passed to a memoised child, used in a `useEffect` dep array). Don't memoise everything.
- Prefer destructured `route?.params` reads at the top of the screen with sane defaults, not deep-link parsing scattered through callbacks.

## Repo gotchas

- **Two App entry points:** `App.js` (real, used by `index.js` because Metro's default `sourceExts` resolves `.js` before `.tsx`) sets up navigation; `App.tsx` is a leftover from the RN template. If you "fix" `App.tsx`, nothing happens — edit `App.js`. Likewise, `__tests__/App.test.tsx` imports `../App` which resolves to `App.js` at runtime but TypeScript may resolve `App.tsx` — the test currently passes only because `App.js` happens to be importable.
- **iOS native sources live in `ios/`, not `ios/PadelScoreboard/`:** `StreamingModule.{swift,m}` and `CameraPreviewManager.{swift,m}` are at the `ios/` root — the Xcode group references them with bare `path = StreamingModule.swift` (no folder prefix), which resolves against the project root. Only the **bridging header** lives inside `ios/PadelScoreboard/` (per `SWIFT_OBJC_BRIDGING_HEADER` build setting). If a duplicate ever reappears at `ios/PadelScoreboard/StreamingModule.swift`, it's dead — delete it.
- **New Arch is on** (`RCTNewArchEnabled=true` in `Info.plist`). Native modules use the legacy `RCTBridgeModule` / `RCT_EXTERN_MODULE` interop, which works under New Arch but means turbo-module codegen is not in play here.
- **Per-screen orientation:** orientation is coordinated in three places — iOS `Info.plist` `UISupportedInterfaceOrientations` lists every orientation the app can ever present (portrait + both landscapes on iPhone, all four on iPad); Android `MainActivity` has `screenOrientation="portrait"` as the launch default; `AppNavigator` sets `orientation: 'portrait'` in default `screenOptions`, with `Stream` overriding to `orientation: 'landscape'` via per-screen options. The native-stack lock (via `react-native-screens`) is what actually rotates the device when you navigate to `Stream`. To add a new always-landscape screen, copy the `Stream` per-screen `options`; to lock something portrait-only, just rely on the default. Adding a new orientation anywhere requires updating all three places.
- **`NSAllowsArbitraryLoads=true`** is set because RTMP ingest URLs are plain TCP. Don't remove it.
