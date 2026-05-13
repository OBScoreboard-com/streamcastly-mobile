# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

LivestreamRC is a React Native app (RN 0.85, React 19, New Arch enabled) that streams a phone/tablet camera feed via RTMP to YouTube / Twitch / TikTok / custom endpoints, with an on-screen sports scoreboard (padel, pickleball, tennis) burned into the encoded video. The app is landscape-only on phones.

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

### JS ↔ native bridge

`src/modules/StreamingBridge.js` is the single JS-side interface to native streaming. It wraps `NativeModules.StreamingModule` plus a `NativeEventEmitter`. The hook `src/hooks/useStreaming.js` consumes those events and exposes `{ status, bitrate, duration, error, thermalThrottle, startPreview, startStream, stopStream, updateOverlay }`.

The native module exposes the same surface on both platforms:
- Methods: `startPreview()` (iOS only — Android starts capture inside `startStream`), `startStream(rtmpUrl, w, h, fps, vBitrate, audioSR, audioBitrate)`, `stopStream()`, `updateOverlay(base64Png)`, `setOverlayVisible(bool)`.
- Events (event names are identical across platforms — keep them in sync if adding new ones): `onStreamConnected`, `onStreamDisconnected`, `onStreamReconnecting`, `onStreamError`, `onBitrateUpdate`, `onThermalThrottle`.

Native implementations:
- **iOS** (`ios/LivestreamRC/StreamingModule.swift`): AVFoundation `AVCaptureSession` → `AVCaptureVideoDataOutput` delegate composites overlay via `CISourceOverCompositing`, then feeds frames to **HaishinKit** (`RTMPConnection` + `RTMPStream`, H.264 via VideoToolbox).
- **Android** (`android/app/src/main/java/com/livestreamrc/streaming/StreamingModule.kt`): **RootEncoder** (`com.github.pedroSG94.RootEncoder`) `GenericCamera2` plus an `ImageObjectFilterRender` GL filter for the overlay. Camera2 + MediaCodec.

### Camera preview component

`src/screens/StreamScreen.js` mounts `requireNativeComponent('CameraPreview')`, backed by:
- iOS: `CameraPreviewManager.swift` registers a `CameraPreviewView` (UIView wrapping `AVCaptureVideoPreviewLayer`). The streaming module posts a `StreamingSessionReady` `NSNotification` carrying the `AVCaptureSession`; the preview view observes it and attaches its layer. **The preview view does not own the session — the StreamingModule does.**
- Android: `CameraPreviewManager.kt` exposes a `com.pedro.library.view.OpenGlView`. The view manager stores the active surface in a static `currentSurface` field; `StreamingModule.startStream` reads that field to know where to render. **There is no separate preview without a stream on Android** — the `OpenGlView` is the surface RootEncoder draws into.

This asymmetry (iOS has a real preview before streaming, Android requires a stream session for the preview pipeline) is why `useEffect` in `StreamScreen` calls `startPreview()` on mount but the Android module does nothing for `startPreview` (it's not even exposed there).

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

`src/utils/secureStorage.js` uses `react-native-keychain` with per-platform service IDs (`com.livestreamrc.streamkey.<platform>`). Keys are stored `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. TikTok and "custom" don't store keys — the user pastes a full RTMP URL each time.

## Repo gotchas

- **Two App entry points:** `App.js` (real, used by `index.js` because Metro's default `sourceExts` resolves `.js` before `.tsx`) sets up navigation; `App.tsx` is a leftover from the RN template. If you "fix" `App.tsx`, nothing happens — edit `App.js`. Likewise, `__tests__/App.test.tsx` imports `../App` which resolves to `App.js` at runtime but TypeScript may resolve `App.tsx` — the test currently passes only because `App.js` happens to be importable.
- **iOS native sources live in `ios/`, not `ios/PadelScoreboard/`:** `StreamingModule.{swift,m}` and `CameraPreviewManager.{swift,m}` are at the `ios/` root — the Xcode group references them with bare `path = StreamingModule.swift` (no folder prefix), which resolves against the project root. Only the **bridging header** lives inside `ios/PadelScoreboard/` (per `SWIFT_OBJC_BRIDGING_HEADER` build setting). If a duplicate ever reappears at `ios/PadelScoreboard/StreamingModule.swift`, it's dead — delete it.
- **New Arch is on** (`RCTNewArchEnabled=true` in `Info.plist`). Native modules use the legacy `RCTBridgeModule` / `RCT_EXTERN_MODULE` interop, which works under New Arch but means turbo-module codegen is not in play here.
- **Landscape lock:** iOS `Info.plist` allows only landscape on iPhone (portrait too on iPad); Android `MainActivity` has `screenOrientation="landscape"`; `AppNavigator` sets `orientation: 'landscape'` in screen options. If a screen looks broken in portrait, that's expected — don't add portrait support without coordinating all three places.
- **`NSAllowsArbitraryLoads=true`** is set because RTMP ingest URLs are plain TCP. Don't remove it.
