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
    // Rotation re-runs layout, so this keeps the feed upright when the same
    // view is used on portrait screens (wizard/hub) and the landscape-locked
    // live screen alike.
    syncOrientation()
  }

  // Match the preview feed to the CURRENT interface orientation instead of a
  // hardcoded landscape. Only the on-screen preview layer is affected — the
  // encoder path in StreamingModule orients its own frames.
  private func syncOrientation() {
    guard let connection = previewLayer?.connection, connection.isVideoOrientationSupported else { return }
    let interface = window?.windowScene?.interfaceOrientation ?? .portrait
    let video: AVCaptureVideoOrientation
    switch interface {
    case .portrait: video = .portrait
    case .portraitUpsideDown: video = .portraitUpsideDown
    case .landscapeLeft: video = .landscapeLeft
    case .landscapeRight: video = .landscapeRight
    default: video = .portrait
    }
    if connection.videoOrientation != video {
      connection.videoOrientation = video
    }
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
    // Same session, layer already up — nothing to rebuild. This matters more
    // than it looks: the session is SHARED across screens (the Go Live tab
    // hands its running session to the live screen), and both views hear every
    // "StreamingSessionReady" re-post. Tearing down and recreating a preview
    // layer against a RUNNING session blocks the main thread on the capture
    // pipeline, and two views doing it during a screen transition was part of
    // a measured multi-second main-thread stall on the way into the live
    // screen. Re-syncing orientation is the only thing a re-post can require.
    if previewLayer?.session === session {
      syncOrientation()
      return
    }
    previewLayer?.removeFromSuperlayer()
    let layer = AVCaptureVideoPreviewLayer(session: session)
    layer.videoGravity = .resizeAspectFill
    layer.frame = bounds
    self.layer.insertSublayer(layer, at: 0)
    previewLayer = layer
    syncOrientation()
  }
}
