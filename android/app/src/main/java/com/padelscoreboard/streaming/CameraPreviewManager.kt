package com.padelscoreboard.streaming

import android.view.SurfaceHolder
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.pedro.encoder.utils.gl.AspectRatioMode
import com.pedro.library.view.OpenGlView

class CameraPreviewManager : SimpleViewManager<OpenGlView>() {

    companion object {
        const val REACT_CLASS = "CameraPreview"

        // Which way the BROADCAST is going out ("landscape" / "portrait"), which
        // is not the same as which way the interface is facing: Go Live pins its
        // activity portrait while the encode follows how the phone is physically
        // held. The GL preview renders at the DISPLAY's rotation, so on that
        // screen it renders portrait-upright while the encoder is already
        // producing landscape — what burns in is right and what the operator
        // sees is not. Null means "follow the display", which is correct on the
        // live screen and the standalone preview, since those rotate with the
        // broadcast.
        var broadcastOrientation: String? = null
            private set

        /** Rotation the GL preview should render at, or null to leave it alone. */
        fun previewRotation(): Int? = when (broadcastOrientation) {
            "landscape" -> 0
            // The sensor delivers landscape, so a portrait picture is that image
            // turned a quarter — the same 90 the encoder is prepared with in
            // StreamingModule.startStream. The two must agree or the preview and
            // the burned frame disagree about which way is up.
            "portrait" -> 90
            else -> null
        }

        // Shared reference so StreamingModule can attach the camera/encoder.
        var currentSurface: OpenGlView? = null
            private set

        // True once OpenGlView's GL pipeline is running (set in surfaceChanged,
        // NOT surfaceCreated — OpenGlView's surfaceCreated is a no-op; its
        // internal GL executor is started from surfaceChanged). Camera2Base
        // can only render once this is true.
        var isSurfaceReady: Boolean = false
            private set

        // StreamingModule registers a single listener at init time. Fires
        // (true) when the GL pipeline becomes available (initial mount, or
        // re-creation after background/foreground), and (false) when the
        // surface is destroyed. Lets the module restart the camera preview
        // automatically without JS round-trips.
        var lifecycleListener: ((available: Boolean) -> Unit)? = null
    }

    override fun getName() = REACT_CLASS

    /**
     * Set by the screen that knows which way the broadcast is going out.
     *
     * Stored on the companion rather than the view because the thing that has
     * to act on it is the CAMERA, which StreamingModule owns — the view is a
     * surface, not the renderer. Applied immediately when a camera is already
     * running, and read again by `startPreview` for the case where the prop
     * arrives before the camera does.
     */
    @ReactProp(name = "broadcastOrientation")
    fun setBroadcastOrientation(view: OpenGlView, value: String?) {
        if (broadcastOrientation == value) return
        broadcastOrientation = value
        StreamingModule.applyPreviewRotation()
    }

    override fun createViewInstance(ctx: ThemedReactContext): OpenGlView {
        val view = OpenGlView(ctx)
        // Default is AspectRatioMode.Adjust which letterboxes when the camera
        // aspect (typically 16:9) doesn't match the view bounds — leaving
        // black bars even when the preview is live. Fill makes the preview
        // cover the whole view.
        view.setAspectRatioMode(AspectRatioMode.Fill)
        currentSurface = view
        isSurfaceReady = false
        // OpenGlView itself implements SurfaceHolder.Callback for its GL
        // pipeline — adding a second callback is independent. Guard each
        // event with `currentSurface === view` so a stale view's lifecycle
        // (e.g., the previous screen being detached after the next one
        // mounts) can't flip the shared flag.
        view.holder.addCallback(object : SurfaceHolder.Callback {
            override fun surfaceCreated(holder: SurfaceHolder) {
                // No-op — OpenGlView's GL is started from surfaceChanged.
            }
            override fun surfaceChanged(holder: SurfaceHolder, fmt: Int, w: Int, h: Int) {
                if (currentSurface === view) {
                    isSurfaceReady = true
                    lifecycleListener?.invoke(true)
                }
            }
            override fun surfaceDestroyed(holder: SurfaceHolder) {
                if (currentSurface === view) {
                    isSurfaceReady = false
                    lifecycleListener?.invoke(false)
                }
            }
        })
        return view
    }

    override fun onDropViewInstance(view: OpenGlView) {
        super.onDropViewInstance(view)
        if (currentSurface === view) {
            currentSurface = null
            isSurfaceReady = false
        }
    }
}
