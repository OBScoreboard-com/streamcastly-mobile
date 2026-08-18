package com.padelscoreboard.streaming

import android.graphics.BitmapFactory
import android.util.Base64
import android.util.Log
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.pedro.common.ConnectChecker
import com.pedro.encoder.input.gl.render.filters.`object`.ImageObjectFilterRender
import com.pedro.encoder.utils.gl.TranslateTo
import com.pedro.library.generic.GenericCamera2
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import kotlin.math.min

class StreamingModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), LifecycleEventListener {

    init {
        reactContext.addLifecycleEventListener(this)
        // Surface lifecycle drives the camera: re-attach automatically when
        // the OpenGlView's GL pipeline becomes available (initial mount or
        // background → foreground), and release the preview when it goes
        // away. Without this, the camera object's isOnPreview flag goes
        // stale after the GL pipeline is torn down by OpenGlView and the
        // preview never restarts → black frames.
        CameraPreviewManager.lifecycleListener = ::onSurfaceLifecycleChanged
    }

    companion object {
        const val NAME = "StreamingModule"

        // The camera the on-screen preview renders through, held statically so
        // CameraPreviewManager can push a rotation at it without a JS round
        // trip. The VIEW is only a surface — the renderer is the camera, and
        // this module owns that.
        @Volatile
        private var previewCamera: GenericCamera2? = null

        /**
         * Point the GL preview at the BROADCAST's rotation rather than the
         * display's.
         *
         * Go Live pins its activity portrait while the encode follows how the
         * phone is held, so the display rotation — which is what RootEncoder
         * renders the preview at by default — is the wrong answer there: the
         * operator watched a portrait-upright scene while the encoder was
         * already producing landscape. Called when the prop changes and again
         * when a preview starts, since either can happen first.
         *
         * Silent no-op when no orientation has been declared: the live screen
         * and the standalone preview rotate WITH the broadcast, so the library
         * default is already right for them.
         */
        fun applyPreviewRotation() {
            val rotation = CameraPreviewManager.previewRotation() ?: return
            val cam = previewCamera ?: return
            UiThreadUtil.runOnUiThread {
                try {
                    cam.glInterface.setRotation(rotation)
                } catch (e: Exception) {
                    // A rotation the renderer will not take is a cosmetic loss,
                    // never a reason to bring a broadcast down.
                    Log.w(NAME, "Could not set preview rotation: ${e.message}")
                }
            }
        }
        private const val EVENT_CONNECTED = "onStreamConnected"
        private const val EVENT_DISCONNECTED = "onStreamDisconnected"
        private const val EVENT_RECONNECTING = "onStreamReconnecting"
        private const val EVENT_ERROR = "onStreamError"
        private const val EVENT_BITRATE = "onBitrateUpdate"
        private const val EVENT_THERMAL = "onThermalThrottle"
        private const val EVENT_RECORDING_SAVED = "onRecordingSaved"
        private const val EVENT_DEVICE_ORIENTATION = "onDeviceOrientation"
        // EVENT_AUDIO_LEVEL is implemented on iOS only for now. Android's
        // RootEncoder owns the mic via its own AudioRecord, and a parallel
        // AudioRecord instance for level metering fails on most devices.
        // A follow-up would tap RootEncoder's internal mic callback to sample
        // peak amplitude without instantiating a second recorder.
        private const val BASE_RECONNECT_DELAY_MS = 1000L
        private const val MAX_RECONNECT_DELAY_MS = 30_000L
        private const val BACKGROUND_GRACE_MS = 12_000L
        private const val MIN_BITRATE = 500_000
        private const val STEP_DOWN = 0.80
        private const val STEP_UP = 1.10
        private const val DOWN_THRESHOLD = 0.70
        private const val UP_THRESHOLD = 0.90
        private const val STABLE_TICKS_REQUIRED = 3
    }

    override fun getName() = NAME

    private var camera: GenericCamera2? = null
    // The OpenGlView the camera is currently rendering into. Each streaming
    // screen mounts its own CameraPreview view, so navigating Preview → Stream
    // swaps CameraPreviewManager.currentSurface underneath a still-alive
    // camera. Rendering would silently continue into the dead view (black
    // screen) unless we rebind via replaceView — ensureCamera handles that.
    private var boundSurface: com.pedro.library.view.OpenGlView? = null
    // startPreview arrived before the native CameraPreview view finished
    // mounting (common: the JS focus effect fires before createViewInstance).
    // Instead of rejecting with NO_SURFACE (which used to leave the screen
    // black until the user backed out), park the promise and complete it from
    // the surface-lifecycle callback the moment the GL surface comes up.
    private var pendingPreviewPromise: Promise? = null
    private var pendingPreviewTimeout: ScheduledFuture<*>? = null
    private var overlayFilter: ImageObjectFilterRender? = null
    // 6-point anchor controlling where the overlay PNG is drawn. Mirrors the
    // JS overlayPosition helper and the iOS overlayPosition property so all
    // three (on-screen preview, on-screen stream view, burned-in stream) stay
    // visually identical. Values match the JS strings exactly.
    private var currentOverlayPosition: String = "bottom-left"
    private var currentRtmpUrl: String = ""
    private var currentBitrate: Int = 2_500_000
    // Adaptive ladder: starts at currentBitrate, steps down on choke and back up
    // when bps is healthy for several consecutive checks. See iOS for thresholds.
    private var effectiveBitrate: Int = 2_500_000
    private var stableTicks = 0
    private var isStreaming = false
    // JS asked for a live preview and hasn't asked us to stop. Used by the
    // surface-lifecycle listener to know whether to (re)start preview when
    // the GL surface comes up. Cleared by stopStream / teardown.
    private var wantsPreview = false
    private var reconnectAttempts = 0
    // When false, the adaptive bitrate ladder holds the target bitrate
    // ("Constant" rate control). Mirrors iOS setAdaptiveEnabled.
    @Volatile private var adaptiveEnabled = true
    // Local recording ("Save video after streaming"): armed by JS before
    // startStream; the MP4 is written next to the app cache while live, then
    // published into MediaStore (the user's gallery) on stop.
    @Volatile private var recordingEnabled = false
    private var recordingPath: String? = null

    private val scheduler = Executors.newSingleThreadScheduledExecutor()
    private var bitrateMonitorFuture: ScheduledFuture<*>? = null
    private var reconnectFuture: ScheduledFuture<*>? = null

    private val connectChecker = object : ConnectChecker {
        override fun onConnectionStarted(url: String) {}

        override fun onConnectionSuccess() {
            isStreaming = true
            reconnectAttempts = 0
            emit(EVENT_CONNECTED, null)
            startBitrateMonitor()
        }

        override fun onConnectionFailed(reason: String) {
            if (isStreaming) {
                scheduleReconnect()
            } else {
                emitError(reason)
            }
        }

        override fun onDisconnect() {
            isStreaming = false
            stopBitrateMonitor()
            emit(EVENT_DISCONNECTED, null)
        }

        override fun onAuthError() {
            emitError("Authentication failed — check your stream key.")
        }

        override fun onAuthSuccess() {}

        override fun onNewBitrate(bitrate: Long) {
            val params = Arguments.createMap().apply { putInt("bps", bitrate.toInt()) }
            emit(EVENT_BITRATE, params)
        }
    }

    // Creates the camera on first use and keeps it bound to whichever
    // OpenGlView is currently mounted. Must be called on the UI thread.
    private fun ensureCamera(view: com.pedro.library.view.OpenGlView): GenericCamera2 {
        val cam = camera ?: GenericCamera2(view, connectChecker).also {
            camera = it
            previewCamera = it
            boundSurface = view
        }
        if (boundSurface !== view) {
            // A new screen mounted its own CameraPreview view — re-point the
            // existing camera pipeline at it so preview (and a live stream)
            // keeps flowing instead of rendering into the dead old surface.
            cam.replaceView(view)
            boundSurface = view
        }
        return cam
    }

    private fun completePendingPreview() {
        pendingPreviewTimeout?.cancel(false)
        pendingPreviewTimeout = null
        pendingPreviewPromise?.resolve(null)
        pendingPreviewPromise = null
    }

    // Live camera preview before streaming. Sets wantsPreview, creates the
    // GenericCamera2 bound to the current OpenGlView, then asks for preview
    // now if the GL surface is already up. If the view or its surface isn't
    // ready yet (typical on first mount — the JS effect fires before
    // createViewInstance/surfaceChanged), the promise is parked and completed
    // by onSurfaceLifecycleChanged as soon as the surface comes up, so the
    // "Starting camera…" placeholder tracks reality. startStream reuses this
    // camera, so going live doesn't restart capture.
    @ReactMethod
    fun startPreview(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                wantsPreview = true
                val view = CameraPreviewManager.currentSurface
                if (view == null || !CameraPreviewManager.isSurfaceReady) {
                    if (view != null) ensureCamera(view)
                    // Supersede any older parked promise (idempotent resolve).
                    pendingPreviewPromise?.resolve(null)
                    pendingPreviewTimeout?.cancel(false)
                    pendingPreviewPromise = promise
                    // Safety net: never leave JS hanging if the surface never
                    // materialises (e.g. the screen unmounted immediately).
                    pendingPreviewTimeout = scheduler.schedule({
                        UiThreadUtil.runOnUiThread {
                            pendingPreviewPromise?.reject(
                                "NO_SURFACE",
                                "Camera surface was not ready within 8s",
                            )
                            pendingPreviewPromise = null
                            pendingPreviewTimeout = null
                        }
                    }, 8, TimeUnit.SECONDS)
                    return@runOnUiThread
                }

                val cam = ensureCamera(view)
                if (!cam.isOnPreview) {
                    cam.startPreview()
                }
                // The prop may have arrived before the camera existed, in which
                // case nothing has carried it yet.
                applyPreviewRotation()
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("PREVIEW_FAIL", e.message ?: "Failed to start preview")
            }
        }
    }

    // Driven by CameraPreviewManager. Fired on surfaceChanged (available=true)
    // and surfaceDestroyed (available=false). The camera object outlives the
    // surface — we only restart preview when wanted and not streaming. Stream
    // interruptions are handled separately by the reconnect path.
    private fun onSurfaceLifecycleChanged(available: Boolean) {
        UiThreadUtil.runOnUiThread {
            try {
                val view = CameraPreviewManager.currentSurface
                if (available && wantsPreview && view != null) {
                    // Create (or rebind to the freshly-mounted view) now —
                    // this covers startPreview calls that arrived before the
                    // native view existed.
                    val cam = ensureCamera(view)
                    if (!cam.isStreaming) {
                        // OpenGlView restarted its GL pipeline — the camera's
                        // isOnPreview may be stale (preview was implicitly
                        // killed when the GL stopped). Stop-then-start to resync.
                        if (cam.isOnPreview) cam.stopPreview()
                        cam.startPreview()
                    }
                    completePendingPreview()
                }
                // On surface lost we deliberately don't call stopPreview:
                // OpenGlView's surfaceDestroyed already called stop() on its
                // GL pipeline, and during streaming the same surface backs
                // the encoder — touching it here can crash the encoder.
            } catch (_: Exception) {
                // Surface lifecycle races aren't fatal. The next event
                // will resync state.
            }
        }
    }

    @ReactMethod
    fun startStream(
        rtmpUrl: String,
        width: Int,
        height: Int,
        fps: Int,
        bitrate: Int,
        audioSampleRate: Int,
        audioBitrate: Int,
        promise: Promise,
    ) {
        UiThreadUtil.runOnUiThread {
            try {
                currentRtmpUrl = rtmpUrl
                currentBitrate = bitrate
                effectiveBitrate = bitrate
                stableTicks = 0

                val view = CameraPreviewManager.currentSurface
                    ?: return@runOnUiThread promise.reject("NO_SURFACE", "Camera preview not mounted")

                // Reuse the camera built by startPreview when present so the
                // preview keeps flowing into the stream instead of restarting;
                // rebinds to this screen's view if a different one is mounted.
                val cam = ensureCamera(view)

                val audioOk = cam.prepareAudio(
                    audioBitrate,
                    audioSampleRate,
                    true,   // isStereo
                    false,  // echoCanceler
                    false,  // noiseSuppressor
                )
                // Low-latency: 1-second keyframe interval lets the platform
                // start serving sooner (default is 2s). Costs ~5–10% extra
                // bitrate.
                //
                // Rotation follows the requested frame shape. The sensor
                // delivers landscape, so a portrait broadcast (height > width,
                // e.g. 720x1280) needs the encoder rotated 90° — without it
                // RootEncoder would letterbox a landscape image into a portrait
                // frame instead of filling it, and the burned-in overlay would
                // sit at the wrong aspect on top of that.
                val rotation = if (height > width) 90 else 0
                val videoOk = cam.prepareVideo(width, height, fps, bitrate, 1, rotation)

                if (!audioOk || !videoOk) {
                    promise.reject("PREPARE_FAIL", "Failed to prepare encoder")
                    return@runOnUiThread
                }

                overlayFilter = ImageObjectFilterRender().also { filter ->
                    filter.setAlpha(1f)
                    applyOverlayLayout(filter, currentOverlayPosition)
                    cam.glInterface.addFilter(filter)
                }

                cam.startStream(rtmpUrl)
                maybeStartRecording(cam)
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("START_FAIL", e.message ?: "Unknown error")
            }
        }
    }

    // ── Local recording ("Save video after streaming") ───────────────────
    //
    // RootEncoder's Camera2Base has startRecord/stopRecord that share the
    // running encoders with the stream, so the file contains exactly the
    // broadcast (overlay burned in). Reflection for the same reason as the
    // torch (see callCamera below): the exact signature moved between 2.x
    // minors, and a recording that silently doesn't start must never take the
    // stream down with it.
    @ReactMethod
    fun setLocalRecording(enabled: Boolean) {
        recordingEnabled = enabled
    }

    private fun maybeStartRecording(cam: GenericCamera2) {
        if (!recordingEnabled) return
        try {
            val dir = java.io.File(reactContext.cacheDir, "recordings").apply { mkdirs() }
            val path = java.io.File(dir, "StreamCastly-${System.currentTimeMillis()}.mp4").absolutePath
            // Prefer startRecord(String); fall back to startRecord(String, listener=null).
            val m1 = cam.javaClass.methods.firstOrNull {
                it.name == "startRecord" && it.parameterTypes.size == 1 &&
                    it.parameterTypes[0] == String::class.java
            }
            val m2 = cam.javaClass.methods.firstOrNull {
                it.name == "startRecord" && it.parameterTypes.size == 2 &&
                    it.parameterTypes[0] == String::class.java
            }
            when {
                m1 != null -> m1.invoke(cam, path)
                m2 != null -> m2.invoke(cam, path, null)
                else -> return
            }
            recordingPath = path
        } catch (_: Exception) {
            // Recording is best-effort; the broadcast carries on without it.
            recordingPath = null
        }
    }

    private fun stopRecordingAndPublish() {
        val path = recordingPath ?: return
        recordingPath = null
        try {
            callCamera("stopRecord")
        } catch (_: Exception) {}
        // Give the muxer a beat to finalise the moov atom before copying the
        // file out — stopRecord returns before the writer thread fully closes.
        scheduler.schedule({ publishRecordingToGallery(path) }, 700, TimeUnit.MILLISECONDS)
    }

    private fun publishRecordingToGallery(path: String) {
        try {
            val file = java.io.File(path)
            if (!file.exists() || file.length() == 0L) {
                emitRecordingSaved(false, "Recording file was empty.")
                return
            }
            val values = android.content.ContentValues().apply {
                put(android.provider.MediaStore.Video.Media.DISPLAY_NAME, file.name)
                put(android.provider.MediaStore.Video.Media.MIME_TYPE, "video/mp4")
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    put(android.provider.MediaStore.Video.Media.RELATIVE_PATH, "Movies/Stream Castly")
                    put(android.provider.MediaStore.Video.Media.IS_PENDING, 1)
                }
            }
            val resolver = reactContext.contentResolver
            val uri = resolver.insert(
                android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values,
            )
            if (uri == null) {
                emitRecordingSaved(false, "Could not create a gallery entry for the recording.")
                return
            }
            resolver.openOutputStream(uri)?.use { out ->
                file.inputStream().use { it.copyTo(out) }
            }
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                values.clear()
                values.put(android.provider.MediaStore.Video.Media.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            }
            file.delete()
            emitRecordingSaved(true, null)
        } catch (e: Exception) {
            emitRecordingSaved(false, "Could not save the recording: ${e.message}")
        }
    }

    private fun emitRecordingSaved(success: Boolean, message: String?) {
        val params = Arguments.createMap().apply {
            putBoolean("success", success)
            if (message != null) putString("message", message)
        }
        emit(EVENT_RECORDING_SAVED, params)
    }

    @ReactMethod
    fun stopStream(promise: Promise) {
        teardownInternal { ok, err ->
            if (ok) promise.resolve(null) else promise.reject("STOP_FAIL", err)
        }
    }

    private fun teardownInternal(completion: ((Boolean, String?) -> Unit)? = null) {
        isStreaming = false
        wantsPreview = false
        cancelReconnect()
        stopBitrateMonitor()
        UiThreadUtil.runOnUiThread {
            try {
                completePendingPreview()
                // Recording stops with the stream; the file is finalised and
                // handed to the gallery off-thread.
                stopRecordingAndPublish()
                camera?.stopStream()
                camera?.stopPreview()
                camera?.glInterface?.clearFilters()
                overlayFilter = null
                camera = null
                previewCamera = null
                boundSurface = null
                // RootEncoder's onDisconnect callback only fires if a connection
                // was actually established. Emit explicitly so a stop while still
                // CONNECTING also returns the JS UI to IDLE. Safe to fire twice —
                // the JS handler is idempotent.
                emit(EVENT_DISCONNECTED, null)
                completion?.invoke(true, null)
            } catch (e: Exception) {
                completion?.invoke(false, e.message)
            }
        }
    }

    // FR-ST-10: native-side safety net. Schedule teardown after a grace period
    // so brief interruptions (notification panel, incoming call) don't kill
    // an ongoing broadcast. If the app returns before the timer fires
    // (onHostResume), the pending teardown is cancelled.
    private var backgroundGraceFuture: ScheduledFuture<*>? = null

    override fun onHostPause() {
        if (!isStreaming) return
        backgroundGraceFuture?.cancel(false)
        backgroundGraceFuture = scheduler.schedule({
            if (isStreaming) {
                teardownInternal()
            }
        }, BACKGROUND_GRACE_MS, TimeUnit.MILLISECONDS)
    }

    override fun onHostResume() {
        backgroundGraceFuture?.cancel(false)
        backgroundGraceFuture = null
    }

    override fun onHostDestroy() {
        backgroundGraceFuture?.cancel(false)
        backgroundGraceFuture = null
        if (isStreaming) {
            teardownInternal()
        }
    }

    /**
     * Receives a base64 PNG from JS (scoreboard render) and pushes it into the
     * GL overlay filter so it composites on the next video frame.
     */
    @ReactMethod
    fun updateOverlay(base64Png: String) {
        try {
            val bytes = Base64.decode(base64Png, Base64.DEFAULT)
            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return
            overlayFilter?.setImage(bmp)
        } catch (e: Exception) {
            // Non-fatal — overlay update failure should not break the stream
        }
    }

    @ReactMethod
    fun setOverlayVisible(visible: Boolean) {
        overlayFilter?.setAlpha(if (visible) 1f else 0f)
    }

    // 6-point anchor. Safe to call before or during a stream — if the filter
    // hasn't been built yet, the value is remembered and applied when the
    // filter is created in startStream.
    @ReactMethod
    fun setOverlayPosition(anchor: String) {
        currentOverlayPosition = anchor
        overlayFilter?.let { applyOverlayLayout(it, anchor) }
    }

    // Applies scale + position for the overlay filter. "fill" mode covers the
    // whole frame (the overlay PNG is a full 16:9 stack canvas, same aspect as
    // the encoded video, so 100% x 100% fills edge-to-edge without distortion);
    // every other anchor uses the historical 35%-width scorebug layout.
    private fun applyOverlayLayout(filter: ImageObjectFilterRender, anchor: String) {
        if (anchor == "fill") {
            filter.setScale(100f, 100f)
            filter.setPosition(TranslateTo.CENTER)
        } else {
            filter.setScale(35f, 12f)
            filter.setPosition(translateToFromAnchor(anchor))
        }
    }

    // Maps the JS-side anchor string to RootEncoder's TranslateTo enum.
    // Anything unknown falls back to BOTTOM_LEFT — the historical default.
    private fun translateToFromAnchor(anchor: String): TranslateTo = when (anchor) {
        "top-left"      -> TranslateTo.TOP_LEFT
        "top-center"    -> TranslateTo.TOP
        "top-right"     -> TranslateTo.TOP_RIGHT
        "bottom-center" -> TranslateTo.BOTTOM
        "bottom-right"  -> TranslateTo.BOTTOM_RIGHT
        else            -> TranslateTo.BOTTOM_LEFT
    }

    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}

    // ── Device orientation sensing ("Auto" orientation, PRISM-style) ─────
    //
    // Raw accelerometer-driven OrientationEventListener: reports the PHYSICAL
    // hold even while the activity is locked portrait and regardless of the
    // system auto-rotate setting — so "match how you hold it" works where UI
    // rotation cannot. Names are in interface terms; JS mostly cares about
    // portrait vs either-landscape. 30° hysteresis bands around the diagonals
    // stop the value flapping when the phone is held at an angle.
    private var orientationListener: android.view.OrientationEventListener? = null
    private var lastEmittedOrientation: String? = null

    @ReactMethod
    fun startDeviceOrientationUpdates() {
        UiThreadUtil.runOnUiThread {
            if (orientationListener != null) return@runOnUiThread
            val listener = object : android.view.OrientationEventListener(reactContext) {
                override fun onOrientationChanged(degrees: Int) {
                    if (degrees == ORIENTATION_UNKNOWN) return
                    val name = when {
                        degrees >= 315 || degrees < 45 -> "portrait"
                        degrees < 135 -> "landscape-right"
                        degrees < 225 -> "portraitUpsideDown"
                        else -> "landscape-left"
                    }
                    if (name != lastEmittedOrientation) {
                        lastEmittedOrientation = name
                        val params = Arguments.createMap().apply { putString("orientation", name) }
                        emit(EVENT_DEVICE_ORIENTATION, params)
                    }
                }
            }
            if (listener.canDetectOrientation()) {
                listener.enable()
                orientationListener = listener
            }
        }
    }

    @ReactMethod
    fun stopDeviceOrientationUpdates() {
        UiThreadUtil.runOnUiThread {
            orientationListener?.disable()
            orientationListener = null
            lastEmittedOrientation = null
        }
    }

    // Flip between front/back cameras. RootEncoder's GenericCamera2 exposes
    // a single-call switch that handles re-attaching the new source to the
    // existing GL pipeline, so the stream and overlay keep flowing.
    @ReactMethod
    fun switchCamera(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                camera?.switchCamera()
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("SWITCH_FAIL", e.message ?: "switchCamera failed")
            }
        }
    }

    // Pinch-to-zoom. factor is the absolute zoom level (1.0 = no zoom).
    // RootEncoder clamps internally; we don't need min/max here.
    @ReactMethod
    fun setZoom(factor: Double) {
        UiThreadUtil.runOnUiThread {
            try {
                camera?.setZoom(factor.toFloat())
            } catch (_: Exception) {
                // Non-fatal; just leave zoom unchanged.
            }
        }
    }

    // Coord-based tap-to-focus isn't first-class in RootEncoder 2.4.x — the
    // public API takes a MotionEvent. Implementing this properly needs a
    // touch-handler in CameraPreviewManager that forwards events here. For
    // now we accept the call so JS is consistent, but it's a no-op on Android.
    @ReactMethod
    fun focusAt(x: Double, y: Double) {
        // TODO: bridge a synthetic MotionEvent from the touch-handler in
        // CameraPreviewManager into camera?.tapToFocus(event).
    }

    // ── Torch + capabilities ─────────────────────────────────────────────
    //
    // These go through reflection rather than direct calls, and that is a
    // deliberate trade rather than uncertainty about the API.
    //
    // RootEncoder moved its camera controls between 2.x minors (Camera2Base ->
    // StreamBase), so `enableLantern`/`getZoomRange` are present under slightly
    // different owners depending on the exact build resolved by Gradle. A direct
    // call that guesses wrong is a COMPILE error that breaks the whole Android
    // build; a reflective one that guesses wrong is a no-op torch button. Given
    // this file already treats every camera control as best-effort (see setZoom
    // above), failing soft is the consistent choice.
    //
    // Once an Android build confirms the signatures on 2.4.7, these can become
    // ordinary calls — the JS contract does not change either way.
    private fun callCamera(name: String): Any? {
        val target = camera ?: return null
        return try {
            val method = target.javaClass.methods.firstOrNull {
                it.name == name && it.parameterTypes.isEmpty()
            } ?: return null
            method.invoke(target)
        } catch (_: Exception) {
            // Not present on this build, or unsupported on this device.
            null
        }
    }

    @ReactMethod
    fun setTorch(on: Boolean) {
        UiThreadUtil.runOnUiThread {
            if (on) callCamera("enableLantern") else callCamera("disableLantern")
        }
    }

    // Enable/disable the adaptive bitrate ladder (iOS parity — previously the
    // JS call was an Android no-op and "Constant" quietly behaved as Adaptive).
    @ReactMethod
    fun setAdaptiveEnabled(enabled: Boolean) {
        adaptiveEnabled = enabled
    }

    // Live mic mute (iOS parity). RootEncoder mutes at the encoder, so the
    // broadcast goes silent without touching the capture pipeline.
    @ReactMethod
    fun setMuted(value: Boolean) {
        UiThreadUtil.runOnUiThread {
            if (value) callCamera("disableAudio") else callCamera("enableAudio")
        }
    }

    // Reflective single-argument call — same best-effort contract as
    // callCamera above, for controls that take a value.
    private fun callCameraArg(name: String, arg: Any): Any? {
        val target = camera ?: return null
        return try {
            val method = target.javaClass.methods.firstOrNull {
                it.name == name && it.parameterTypes.size == 1
            } ?: return null
            val p = method.parameterTypes[0]
            val coerced: Any = when {
                arg is Number && (p == Int::class.javaPrimitiveType || p == Integer::class.java) -> arg.toInt()
                arg is Number && (p == Float::class.javaPrimitiveType || p == java.lang.Float::class.java) -> arg.toFloat()
                arg is Number && (p == Double::class.javaPrimitiveType || p == java.lang.Double::class.java) -> arg.toDouble()
                else -> arg
            }
            method.invoke(target, coerced)
        } catch (_: Exception) {
            null
        }
    }

    // Camera Pro: exposure compensation. JS sends a normalised -1..1 value;
    // it is mapped onto the device's own exposure range (RootEncoder exposes
    // getMinExposure/getMaxExposure/setExposure on its Camera2 manager).
    @ReactMethod
    fun setExposureCompensation(value: Double) {
        UiThreadUtil.runOnUiThread {
            val minEv = (callCamera("getMinExposure") as? Number)?.toDouble()
            val maxEv = (callCamera("getMaxExposure") as? Number)?.toDouble()
            if (minEv == null || maxEv == null || maxEv <= minEv) return@runOnUiThread
            val clamped = value.coerceIn(-1.0, 1.0)
            val ev = if (clamped >= 0) clamped * maxEv else -clamped * minEv
            callCameraArg("setExposure", ev.toInt())
        }
    }

    // Camera Pro: autofocus on ("auto") or focus lock ("locked").
    @ReactMethod
    fun setFocusMode(mode: String) {
        UiThreadUtil.runOnUiThread {
            if (mode == "auto") callCamera("enableAutoFocus") else callCamera("disableAutoFocus")
        }
    }

    // White-balance presets aren't exposed by RootEncoder's public surface;
    // accepted (bridge parity with iOS) but a no-op here. Capabilities report
    // supportsWhiteBalance=false so the UI hides the control.
    @ReactMethod
    fun setWhiteBalance(mode: String) {}

    /**
     * Is the SYSTEM auto-rotate lock on?
     *
     * Android exposes this as a settings flag, so the answer is real rather
     * than inferred: ACCELEROMETER_ROTATION is 1 when auto-rotate is enabled
     * and 0 when the user has locked rotation. iOS has no equivalent public
     * API and resolves null there — callers must treat null as "unknown" and
     * must not phrase a message as though it were "locked".
     *
     * Note this does NOT affect the app's own orientation sensing: the
     * OrientationEventListener above reads the accelerometer directly and keeps
     * reporting through the lock. This is here so the UI can explain the lock
     * to someone who expects the screen to turn, not because anything depends
     * on it.
     */
    @ReactMethod
    fun isRotationLocked(promise: Promise) {
        try {
            val on = android.provider.Settings.System.getInt(
                reactContext.contentResolver,
                android.provider.Settings.System.ACCELEROMETER_ROTATION,
                1,
            )
            promise.resolve(on == 0)
        } catch (e: Exception) {
            // Setting missing or unreadable (some OEM ROMs): unknown, not false.
            promise.resolve(null)
        }
    }

    // Android exposes a continuous zoom range rather than discrete lens stops.
    // We report the range and let JS synthesise sensible buttons from it — the
    // ultra-wide shows up as a min below 1.0 on phones that have one.
    @ReactMethod
    fun getCameraCapabilities(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                val range = callCamera("getZoomRange")
                var minZoom = 1.0
                var maxZoom = 1.0
                if (range != null) {
                    val lower = range.javaClass.getMethod("getLower").invoke(range)
                    val upper = range.javaClass.getMethod("getUpper").invoke(range)
                    minZoom = (lower as? Number)?.toDouble() ?: 1.0
                    maxZoom = (upper as? Number)?.toDouble() ?: 1.0
                }
                val hasTorch = reactContext.packageManager
                    .hasSystemFeature(android.content.pm.PackageManager.FEATURE_CAMERA_FLASH)

                val supportsExposure =
                    callCamera("getMinExposure") != null && callCamera("getMaxExposure") != null

                val map = Arguments.createMap().apply {
                    putDouble("minZoom", minZoom)
                    putDouble("maxZoom", maxZoom)
                    // No discrete lens list on this platform — JS derives stops
                    // from the range instead.
                    putArray("lenses", Arguments.createArray())
                    putBoolean("hasTorch", hasTorch)
                    putBoolean("hasFrontCamera", true)
                    // Camera Pro surface: what the pro strip may render.
                    putBoolean("supportsExposure", supportsExposure)
                    putBoolean("supportsFocusLock", true)
                    putBoolean("supportsWhiteBalance", false)
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.resolve(null)
            }
        }
    }

    // Battery, thermal and free disk for the pre-flight strip. Every value is
    // optional — an unsupported reading resolves as null rather than failing
    // the whole call, because a missing battery percentage should not cost the
    // user their thermal warning.
    @ReactMethod
    fun getDeviceStatus(promise: Promise) {
        try {
            val map = Arguments.createMap()

            val batteryIntent = reactContext.registerReceiver(
                null,
                android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED),
            )
            if (batteryIntent != null) {
                val level = batteryIntent.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1)
                val scale = batteryIntent.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, -1)
                if (level >= 0 && scale > 0) {
                    map.putDouble("batteryLevel", level.toDouble() / scale.toDouble())
                } else {
                    map.putNull("batteryLevel")
                }
                val status = batteryIntent.getIntExtra(android.os.BatteryManager.EXTRA_STATUS, -1)
                map.putBoolean(
                    "batteryCharging",
                    status == android.os.BatteryManager.BATTERY_STATUS_CHARGING ||
                        status == android.os.BatteryManager.BATTERY_STATUS_FULL,
                )
            } else {
                map.putNull("batteryLevel")
                map.putBoolean("batteryCharging", false)
            }

            // Thermal status is API 29+. Below that we report nominal rather
            // than "unknown" — an old device with no thermal API is not a
            // warning the operator can act on.
            var thermal = "nominal"
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                val pm = reactContext.getSystemService(android.content.Context.POWER_SERVICE)
                    as? android.os.PowerManager
                thermal = when (pm?.currentThermalStatus) {
                    android.os.PowerManager.THERMAL_STATUS_NONE,
                    android.os.PowerManager.THERMAL_STATUS_LIGHT -> "nominal"
                    android.os.PowerManager.THERMAL_STATUS_MODERATE -> "fair"
                    android.os.PowerManager.THERMAL_STATUS_SEVERE -> "serious"
                    android.os.PowerManager.THERMAL_STATUS_CRITICAL,
                    android.os.PowerManager.THERMAL_STATUS_EMERGENCY,
                    android.os.PowerManager.THERMAL_STATUS_SHUTDOWN -> "critical"
                    else -> "nominal"
                }
            }
            map.putString("thermalState", thermal)

            val stat = android.os.StatFs(reactContext.filesDir.absolutePath)
            map.putDouble("freeDiskBytes", stat.availableBytes.toDouble())

            promise.resolve(map)
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }

    private fun scheduleReconnect() {
        reconnectFuture?.cancel(false)
        val delayMs = min(
            BASE_RECONNECT_DELAY_MS * (1 shl reconnectAttempts),
            MAX_RECONNECT_DELAY_MS,
        )
        reconnectAttempts++

        val params = Arguments.createMap().apply { putInt("attempt", reconnectAttempts) }
        emit(EVENT_RECONNECTING, params)

        reconnectFuture = scheduler.schedule({
            UiThreadUtil.runOnUiThread {
                camera?.streamClient?.reTry(delayMs, "auto-reconnect", null)
            }
        }, delayMs, TimeUnit.MILLISECONDS)
    }

    private fun cancelReconnect() {
        reconnectFuture?.cancel(false)
        reconnectFuture = null
        reconnectAttempts = 0
    }

    private fun startBitrateMonitor() {
        bitrateMonitorFuture = scheduler.scheduleAtFixedRate({
            val bps = camera?.bitrate ?: 0
            val params = Arguments.createMap().apply { putInt("bps", bps) }
            emit(EVENT_BITRATE, params)

            if (bps <= 0) return@scheduleAtFixedRate
            // "Constant" rate control: report bps but never move the setpoint.
            if (!adaptiveEnabled) return@scheduleAtFixedRate
            val target = currentBitrate
            val effective = effectiveBitrate

            // Step down: bps fell well below the encoder's current setpoint.
            if (bps < (effective * DOWN_THRESHOLD).toInt()) {
                val next = maxOf((effective * STEP_DOWN).toInt(), MIN_BITRATE)
                if (next < effective) {
                    effectiveBitrate = next
                    stableTicks = 0
                    val t = Arguments.createMap().apply { putBoolean("throttled", true) }
                    emit(EVENT_THERMAL, t)
                    UiThreadUtil.runOnUiThread {
                        camera?.setVideoBitrateOnFly(next)
                    }
                }
                return@scheduleAtFixedRate
            }

            // Step up: bps is healthy AND we're below target. Require several
            // consecutive healthy ticks before climbing to avoid oscillation.
            if (bps >= (effective * UP_THRESHOLD).toInt() && effective < target) {
                stableTicks++
                if (stableTicks >= STABLE_TICKS_REQUIRED) {
                    val next = minOf((effective * STEP_UP).toInt(), target)
                    if (next > effective) {
                        effectiveBitrate = next
                        stableTicks = 0
                        val t = Arguments.createMap().apply {
                            putBoolean("throttled", next < target)
                        }
                        emit(EVENT_THERMAL, t)
                        UiThreadUtil.runOnUiThread {
                            camera?.setVideoBitrateOnFly(next)
                        }
                    }
                }
                return@scheduleAtFixedRate
            }

            stableTicks = 0
        }, 2, 2, TimeUnit.SECONDS)
    }

    private fun stopBitrateMonitor() {
        bitrateMonitorFuture?.cancel(false)
        bitrateMonitorFuture = null
    }

    private fun emit(event: String, params: WritableMap?) {
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(event, params)
    }

    private fun emitError(message: String) {
        val params = Arguments.createMap().apply { putString("message", message) }
        emit(EVENT_ERROR, params)
    }

    override fun invalidate() {
        super.invalidate()
        isStreaming = false
        wantsPreview = false
        orientationListener?.disable()
        orientationListener = null
        CameraPreviewManager.lifecycleListener = null
        cancelReconnect()
        stopBitrateMonitor()
        pendingPreviewTimeout?.cancel(false)
        pendingPreviewTimeout = null
        pendingPreviewPromise = null
        scheduler.shutdown()
        UiThreadUtil.runOnUiThread {
            camera?.stopStream()
            camera?.stopPreview()
        }
    }
}
