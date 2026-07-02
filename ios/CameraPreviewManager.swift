import Foundation
import AVFoundation
import UIKit
import React

@objc(CameraPreviewManager)
class CameraPreviewManager: RCTViewManager {

  override func view() -> UIView! {
    return CameraPreviewView()
  }

  override static func requiresMainQueueSetup() -> Bool { true }
}

class CameraPreviewView: UIView {
  private var previewLayer: AVCaptureVideoPreviewLayer?

  override init(frame: CGRect) {
    super.init(frame: frame)
    backgroundColor = .black
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(handleSessionReady(_:)),
      name: NSNotification.Name("StreamingSessionReady"),
      object: nil
    )
  }

  required init?(coder: NSCoder) { fatalError() }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    previewLayer?.frame = bounds
  }

  // Pull-path for the session: if this view mounts *after* the streaming
  // module already posted "StreamingSessionReady" (RN mounts native views
  // asynchronously, so the ordering is a race), grab the live session
  // directly instead of showing black until the next startPreview re-post.
  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard window != nil, previewLayer == nil,
          let session = StreamingModule.activeSession else { return }
    attachSession(session)
  }

  @objc private func handleSessionReady(_ notification: Notification) {
    guard let session = notification.object as? AVCaptureSession else { return }
    DispatchQueue.main.async { [weak self] in
      self?.attachSession(session)
    }
  }

  func attachSession(_ session: AVCaptureSession) {
    previewLayer?.removeFromSuperlayer()
    let layer = AVCaptureVideoPreviewLayer(session: session)
    layer.videoGravity = .resizeAspectFill
    layer.frame = bounds
    if let connection = layer.connection, connection.isVideoOrientationSupported {
      connection.videoOrientation = .landscapeRight
    }
    self.layer.insertSublayer(layer, at: 0)
    previewLayer = layer
  }
}
