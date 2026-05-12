package com.padelscoreboard.streaming

import android.graphics.BitmapFactory
import android.util.Base64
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
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val NAME = "StreamingModule"
        private const val EVENT_CONNECTED = "onStreamConnected"
        private const val EVENT_DISCONNECTED = "onStreamDisconnected"
        private const val EVENT_RECONNECTING = "onStreamReconnecting"
        private const val EVENT_ERROR = "onStreamError"
        private const val EVENT_BITRATE = "onBitrateUpdate"
        private const val EVENT_THERMAL = "onThermalThrottle"
        private const val BASE_RECONNECT_DELAY_MS = 1000L
        private const val MAX_RECONNECT_DELAY_MS = 30_000L
    }

    override fun getName() = NAME

    private var camera: GenericCamera2? = null
    private var overlayFilter: ImageObjectFilterRender? = null
    private var currentRtmpUrl: String = ""
    private var currentBitrate: Int = 2_500_000
    private var isStreaming = false
    private var reconnectAttempts = 0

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

                val openGlView = CameraPreviewManager.currentSurface
                    ?: return@runOnUiThread promise.reject("NO_SURFACE", "Camera preview not mounted")

                camera = GenericCamera2(openGlView, connectChecker).apply {
                    val audioOk = prepareAudio(
                        audioBitrate,
                        audioSampleRate,
                        true,   // isStereo
                        false,  // echoCanceler
                        false,  // noiseSuppressor
                    )
                    val videoOk = prepareVideo(width, height, fps, bitrate, 0)

                    if (!audioOk || !videoOk) {
                        promise.reject("PREPARE_FAIL", "Failed to prepare encoder")
                        return@apply
                    }

                    overlayFilter = ImageObjectFilterRender().also { filter ->
                        filter.setAlpha(1f)
                        filter.setScale(35f, 12f)
                        filter.setPosition(TranslateTo.BOTTOM_LEFT)
                        glInterface.addFilter(filter)
                    }

                    startStream(rtmpUrl)
                }

                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("START_FAIL", e.message ?: "Unknown error")
            }
        }
    }

    @ReactMethod
    fun stopStream(promise: Promise) {
        isStreaming = false
        cancelReconnect()
        stopBitrateMonitor()
        UiThreadUtil.runOnUiThread {
            try {
                camera?.stopStream()
                camera?.stopPreview()
                camera?.glInterface?.clearFilters()
                overlayFilter = null
                camera = null
                // RootEncoder's onDisconnect callback only fires if a connection
                // was actually established. Emit explicitly so a stop while still
                // CONNECTING also returns the JS UI to IDLE. Safe to fire twice —
                // the JS handler is idempotent.
                emit(EVENT_DISCONNECTED, null)
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("STOP_FAIL", e.message)
            }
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

    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}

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

            // Heuristic: if the encoder's actual bitrate falls below 60% of target,
            // we're likely thermally throttled — drop the target so we stay smooth.
            val throttled = bps in 1 until (currentBitrate * 0.6).toInt()
            if (throttled) {
                val t = Arguments.createMap().apply { putBoolean("throttled", true) }
                emit(EVENT_THERMAL, t)
                UiThreadUtil.runOnUiThread {
                    camera?.setVideoBitrateOnFly((currentBitrate * 0.6).toInt())
                }
            }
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
        cancelReconnect()
        stopBitrateMonitor()
        scheduler.shutdown()
        UiThreadUtil.runOnUiThread {
            camera?.stopStream()
            camera?.stopPreview()
        }
    }
}
