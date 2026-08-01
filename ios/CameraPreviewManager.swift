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
  // ONE preview layer for the whole app, MOVED between hosts — never one per
  // view. Creating an AVCaptureVideoPreviewLayer against a running session
  // reconfigures the session on the MAIN thread (measured multi-second stall
  // during the go-live transition); re-parenting one CALayer is free.
  private static var sharedLayer: AVCaptureVideoPreviewLayer?
  private static weak var currentHost: CameraPreviewView?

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
    guard Self.currentHost === self, let layer = Self.sharedLayer else { return }
    layer.frame = bounds
    // Rotation re-runs layout, so this keeps the feed upright when the same
    // view is used on portrait screens and the orientation-locked live screen.
    syncOrientation()
  }

  // Match the preview feed to the CURRENT interface orientation. Only the
  // on-screen preview layer is affected — the encoder path in StreamingModule
  // orients its own frames.
  private func syncOrientation() {
    guard Self.currentHost === self,
          let connection = Self.sharedLayer?.connection,
          connection.isVideoOrientationSupported else { return }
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

  // A freshly-windowed view is the foreground screen — it takes the layer.
  // This is the hand-over: the live screen mounts and adopts the layer the
  // viewfinder was using, no session work involved.
  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard window != nil, let session = StreamingModule.activeSession else { return }
    attachSession(session)
  }

  @objc private func handleSessionReady(_ notification: Notification) {
    guard let session = notification.object as? AVCaptureSession else { return }
    DispatchQueue.main.async { [weak self] in
      guard let self, self.window != nil else { return }
      // Re-posts reach EVERY mounted preview view (the viewfinder stays
      // mounted behind the live screen). Only adopt when nobody visible
      // holds the layer — otherwise a background tab would steal the feed
      // from the screen the user is looking at.
      if let host = Self.currentHost, host !== self, host.window != nil { return }
      self.attachSession(session)
    }
  }

  func attachSession(_ session: AVCaptureSession) {
    if let layer = Self.sharedLayer, layer.session === session {
      adopt(layer)
      return
    }
    // New or replaced session: the one place a layer is actually created.
    Self.sharedLayer?.removeFromSuperlayer()
    let layer = AVCaptureVideoPreviewLayer(session: session)
    layer.videoGravity = .resizeAspectFill
    Self.sharedLayer = layer
    adopt(layer)
  }

  private func adopt(_ layer: AVCaptureVideoPreviewLayer) {
    if Self.currentHost !== self || layer.superlayer !== self.layer {
      CATransaction.begin()
      CATransaction.setDisableActions(true)
      layer.removeFromSuperlayer()
      layer.frame = bounds
      self.layer.insertSublayer(layer, at: 0)
      CATransaction.commit()
      Self.currentHost = self
    }
    syncOrientation()
  }
}
