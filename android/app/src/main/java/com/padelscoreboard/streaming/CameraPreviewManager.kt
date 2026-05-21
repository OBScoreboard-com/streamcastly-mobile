package com.padelscoreboard.streaming

import android.view.SurfaceHolder
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.pedro.encoder.utils.gl.AspectRatioMode
import com.pedro.library.view.OpenGlView

class CameraPreviewManager : SimpleViewManager<OpenGlView>() {

    companion object {
        const val REACT_CLASS = "CameraPreview"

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
