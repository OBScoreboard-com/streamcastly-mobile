# PRISM-parity Phase 1 + 2 — design

Status: approved scope (user), implementation in progress. No commits until user asks.
Source study: PRISM Live Studio iOS (explored via iPhone Mirroring, 2026-07-31).

## Scope

Phase 1
1. **Go-Live ready experience** — extend `GoLiveScreen` (it already has preflight,
   destination chip, camera rail): editable stream **title**, a **quality sheet**
   (resolution / fps / bitrate / adaptive) replacing the read-only format caption,
   and live-screen status additions (battery % HUD, wired-up `AudioLevelMeter`).
2. **Save video after streaming** — local MP4 recorded while live, saved to the
   camera roll when the stream ends. Toggle on GoLiveScreen, persisted preference.
3. **Quality parity** — per-stream fps + adaptive toggle (GoLive previously
   hardcoded `fps:30, adaptive:true`); Android gains `setAdaptiveEnabled` parity.
4. **Clock + timer overlays** — native-catalog common overlays: live wall clock
   and elapsed match timer, usable for all sports.

Phase 2
5. **Camera controls** — StreamScreen lens rail driven by `getCameraCapabilities`
   (replacing hardcoded zoom presets), capability-driven torch, plus a Camera Pro
   strip: EV compensation (both platforms), AF/MF (iOS lock; Android autofocus
   on/off + real tap-to-focus, currently a stub), WB presets (iOS; Android auto
   best-effort).
6. **YouTube metadata** — editable title/description/privacy, thumbnail upload,
   list + reuse upcoming scheduled broadcasts.
7. **Live chat** — operator-facing chat panel on StreamScreen: YouTube
   liveChatMessages polling; Twitch anonymous IRC-over-WebSocket read-only.

## Decisions

- **No new screen**: PRISM's "Ready" sheet maps onto `GoLiveScreen`; its local
  `ControlSheet`/`SheetRow` pattern hosts the new title + quality sheets.
- **Bridge surface stays identical across platforms** (CLAUDE.md rule). New
  native methods added to BOTH modules: `setLocalRecording(enabled)`,
  `setExposureCompensation(value)`, `setFocusMode(mode)`, `setWhiteBalance(mode)`;
  Android additionally gains the missing `setAdaptiveEnabled` and a working
  `focusAt`. Capabilities gain `minExposure/maxExposure/supportsWhiteBalance` so
  UI renders only what the device supports.
- **Recording**: iOS `AVAssetWriter` fed from the existing
  video/audio `captureOutput` delegate (composited frames, overlay included);
  Android RootEncoder `startRecord/stopRecord`. File finalised on `stopStream`,
  then moved to Photos (iOS `PHPhotoLibrary`, needs `NSPhotoLibraryAddUsageDescription`;
  Android `MediaStore.Video`, no runtime permission on API 29+). Recording state
  is armed pre-start via `setLocalRecording(true)`; native starts/stops it with
  the stream. Failure to record NEVER fails the stream (log + event only).
- **Quality options module**: option tables move out of `StreamSetupScreen` into
  `src/features/streaming/qualityOptions.js`, shared by Setup + GoLive.
- **Overlays**: two new entries in `components/overlays/index.js` COMMON registry
  (`clock-pill`, `match-timer`) rendered by a new `ClockOverlays.js`; both flagged
  so `stackHash` treats them as dynamic (existing `liveClock` mechanism); match
  timer consumes `ctx.clock` (already in `stackContext`).
- **YouTube**: extend `youtubeLive.js` (`listUpcomingBroadcasts`, `setThumbnail`,
  description + reuse-existing-broadcast support in `createYouTubeBroadcast`).
  Metadata UI is a GoLiveScreen sheet shown for YouTube destinations; values flow
  through `buildStreamParams` → `destination.resolveIngest`.
- **Chat**: `src/features/streaming/chat/` — `useLiveChat({platform, ids})` with
  two adapters; StreamScreen left-side slide-in panel (mirrors overlay panel
  pattern), operator-facing only (not burned into the broadcast).
- **Pre-live mic meter is out of scope**: mic attaches at `startStream` on both
  platforms (preflight.js documents this); instead the existing (currently dead)
  `AudioLevelMeter` is mounted on StreamScreen fed by `useStreaming().audioLevel`
  (iOS emits `onAudioLevel` today; Android documented gap remains).
- PRISM features deliberately NOT copied: VTuber, screen-cast, AR stickers,
  multistream UI (Phase 3), intro video (Phase 3), keyframe-interval UI (default
  stays), remote control (Phase 3).
