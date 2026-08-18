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
    // A pinned interface does not re-lay out when the phone turns, so
    // `layoutSubviews` — the usual trigger for syncing — never fires on the one
    // screen that needs it. The device notification is the only signal there is.
    UIDevice.current.beginGeneratingDeviceOrientationNotifications()
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(handleDeviceOrientationChange),
      name: UIDevice.orientationDidChangeNotification,
      object: nil
    )
  }

  required init?(coder: NSCoder) { fatalError() }

  deinit {
    NotificationCenter.default.removeObserver(self)
    UIDevice.current.endGeneratingDeviceOrientationNotifications()
  }

  @objc private func handleDeviceOrientationChange() {
    // Only matters while a broadcast orientation is driving us; otherwise the
    // interface has already handled it through layout.
    guard broadcastOrientation != nil else { return }
    DispatchQueue.main.async { [weak self] in self?.syncOrientation() }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard Self.currentHost === self, let layer = Self.sharedLayer else { return }
    layer.frame = bounds
    // Rotation re-runs layout, so this keeps the feed upright when the same
    // view is used on portrait screens and the orientation-locked live screen.
    syncOrientation()
  }

  // THE BROADCAST's orientation, when the host screen tells us one. Go Live
  // pins its interface portrait while the encode follows how the phone is
  // physically held, so on that screen the interface is the WRONG thing to
  // follow: turning the phone sideways left the preview showing an upright
  // portrait scene inside a 16:9 frame, while the encoder was already
  // producing landscape. What was burned in was right and what the operator
  // was looking at was not.
  //
  // Only ever set by a screen that knows better. Unset (the live screen, the
  // standalone preview) keeps the interface behaviour, which is correct there
  // because those screens rotate with the broadcast.
  @objc var broadcastOrientation: NSString? {
    didSet { syncOrientation() }
  }

  // Match the preview feed to whichever orientation applies. Only the on-screen
  // preview layer is affected — the encoder path in StreamingModule orients its
  // own frames.
  private func syncOrientation() {
    guard Self.currentHost === self,
          let connection = Self.sharedLayer?.connection,
          connection.isVideoOrientationSupported else { return }
    let video = resolvedVideoOrientation()
    if connection.videoOrientation != video {
      connection.videoOrientation = video
    }
  }

  private func resolvedVideoOrientation() -> AVCaptureVideoOrientation {
    // A landscape broadcast still has two ways up, and the interface cannot say
    // which because it is pinned. The DEVICE knows: `.landscapeLeft` on
    // UIDevice is `.landscapeRight` for a capture connection (UIKit names the
    // rotation, AVFoundation names the resulting image), and getting that pair
    // backwards is how a preview ends up upside down.
    if let broadcast = broadcastOrientation as String? {
      if broadcast == "landscape" {
        switch UIDevice.current.orientation {
        case .landscapeLeft: return .landscapeRight
        case .landscapeRight: return .landscapeLeft
        default:
          // Held flat, or the sensor has not reported yet: keep whichever
          // landscape is already up rather than snapping to a guess.
          let current = Self.sharedLayer?.connection?.videoOrientation
          return current == .landscapeLeft ? .landscapeLeft : .landscapeRight
        }
      }
      if broadcast == "portrait" { return .portrait }
    }

    let interface = window?.windowScene?.interfaceOrientation ?? .portrait
    switch interface {
    case .portrait: return .portrait
    case .portraitUpsideDown: return .portraitUpsideDown
    case .landscapeLeft: return .landscapeLeft
    case .landscapeRight: return .landscapeRight
    default: return .portrait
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
