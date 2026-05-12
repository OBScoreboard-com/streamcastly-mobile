package com.padelscoreboard.streaming

import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.pedro.library.view.OpenGlView

class CameraPreviewManager : SimpleViewManager<OpenGlView>() {

    companion object {
        const val REACT_CLASS = "CameraPreview"

        // Shared reference so StreamingModule can attach the camera/encoder.
        var currentSurface: OpenGlView? = null
    }

    override fun getName() = REACT_CLASS

    override fun createViewInstance(ctx: ThemedReactContext): OpenGlView {
        val view = OpenGlView(ctx)
        currentSurface = view
        return view
    }

    override fun onDropViewInstance(view: OpenGlView) {
        super.onDropViewInstance(view)
        if (currentSurface === view) currentSurface = null
    }
}
