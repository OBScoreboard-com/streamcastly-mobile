import Foundation
import AVFoundation
import CoreImage
import React
import HaishinKit
import VideoToolbox
import UIKit

@objc(StreamingModule)
class StreamingModule: RCTEventEmitter, AVCaptureVideoDataOutputSampleBufferDelegate, AVCaptureAudioDataOutputSampleBufferDelegate {

  // MARK: - Properties

  private var rtmpConnection: RTMPConnection?
  private var rtmpStream: RTMPStream?
  // Optional secondary destinations for simulcast. The primary stream above
  // drives status/reconnect/UI; secondaries are fire-and-forget fan-outs
  // that receive the same raw frames. Each secondary runs its own RTMPStream
  // (and thus its own encoder), so total CPU scales linearly with N. Hard-cap
  // to 2 secondaries (3 destinations total) to avoid thermal collapse on iPhones.
  private var secondaryStreams: [(connection: RTMPConnection, stream: RTMPStream, appUrl: String, key: String)] = []
  private static let maxSecondaries = 2
  private var captureSession: AVCaptureSession?
  // The live capture session, readable by CameraPreviewView so a preview view
  // mounted after the "StreamingSessionReady" notification fired can attach
  // immediately instead of waiting for a re-post (which only happened on the
  // next startPreview call — one cause of long black-preview stalls).
  static private(set) weak var activeSession: AVCaptureSession?
  private var videoOutput: AVCaptureVideoDataOutput?
  private var audioOutput: AVCaptureAudioDataOutput?
  private var videoDeviceInput: AVCaptureDeviceInput?
  // Current camera position so switchCamera can flip to the other one.
  private var currentCameraPosition: AVCaptureDevice.Position = .back

  private let sessionQueue = DispatchQueue(label: "com.padelscoreboard.session", qos: .userInteractive)
  private let ciContext = CIContext(options: [.useSoftwareRenderer: false])

  private var overlayImage: CIImage?
  private var overlayVisible = true
  // 6-point anchor controlling where compositeOverlay draws the overlay PNG
  // on each frame. Mirrors the JS overlayPosition helper so the on-screen
  // scoreboard and the burned-in stream stay visually identical.
  // Values: "top-left" | "top-center" | "top-right"
  //         "bottom-left" | "bottom-center" | "bottom-right"
  private var overlayPosition: String = "bottom-left"

  private var currentRtmpUrl = ""
  private var currentAppUrl = ""
  private var currentStreamKey = ""
  private var currentBitrate = 2_500_000
  // Adaptive ladder: starts at currentBitrate, steps down when the wire bps
  // falls below DOWN_THRESHOLD * effective, steps back up after STABLE_TICKS
  // consecutive measurements above UP_THRESHOLD * effective.
  private var effectiveBitrate = 2_500_000
  private var stableTicks = 0
  private static let minBitrate = 500_000
  private static let stepDown = 0.80   // multiply effective by this on choke
  private static let stepUp = 1.10     // multiply effective by this on recovery
  private static let downThreshold = 0.70
  private static let upThreshold = 0.90
  private static let stableTicksRequired = 3 // ~6s of healthy bitrate
  private var currentVideoWidth = 1280
  private var currentVideoHeight = 720
  private var currentFps = 30
  private var isStreaming = false
  private var isTearingDown = false
  // Set when the RTMP connect succeeded but publish() was rejected by the
  // server — a terminal condition that must NOT trigger an auto-reconnect loop.
  private var publishFailed = false
  // When false, the adaptive bitrate ladder is disabled and the encoder holds
  // the target bitrate ("Constant" video quality in setup). Default on.
  private var adaptiveEnabled = true
  // When true, mic audio frames are dropped before reaching the encoder
  // (live "mute" toggle). Default unmuted.
  private var muted = false
  private var reconnectAttempts = 0
  private var reconnectTimer: Timer?
  private var bitrateTimer: Timer?
  private var statusTask: Task<Void, Never>?

  // Counters used to confirm frames are actually leaving the capture pipeline.
  // If these stay at 0 while `isStreaming` is true, the issue is in our
  // delegate plumbing. If they tick up but YouTube still shows nothing, the
  // issue is in HaishinKit / VideoToolbox encoding.
  private var videoFramesAppended: Int = 0
  private var audioFramesAppended: Int = 0

  // Mic level emission — peak-detect on each audio buffer and emit at ~10 Hz.
  // Higher rates flood the JS bridge for no perceptible UI benefit.
  private var lastAudioLevelEmit: TimeInterval = 0
  private static let audioLevelEmitInterval: TimeInterval = 0.1

  // MARK: - RCTEventEmitter

  override func supportedEvents() -> [String]! {
    return [
      "onStreamConnected",
      "onStreamDisconnected",
      "onStreamReconnecting",
      "onStreamError",
      "onBitrateUpdate",
      "onThermalThrottle",
      "onAudioLevel",
    ]
  }

  override static func requiresMainQueueSetup() -> Bool { false }

  // FR-ST-10: native-side safety net for the JS AppState listener. We give a
  // grace period (12s) before tearing down so transient interruptions (a
  // notification panel pull, an incoming call) don't kill an ongoing broadcast.
  // If the app comes back to foreground inside the window, the timer is cancelled.
  private var backgroundGraceTimer: Timer?
  private static let backgroundGraceSeconds: TimeInterval = 12

  override init() {
    super.init()
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(handleAppDidEnterBackground),
      name: UIApplication.didEnterBackgroundNotification,
      object: nil
    )
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(handleAppWillEnterForeground),
      name: UIApplication.willEnterForegroundNotification,
      object: nil
    )
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  @objc private func handleAppDidEnterBackground() {
    guard isStreaming, !isTearingDown else { return }
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      self.backgroundGraceTimer?.invalidate()
      self.backgroundGraceTimer = Timer.scheduledTimer(
        withTimeInterval: Self.backgroundGraceSeconds, repeats: false
      ) { [weak self] _ in
        guard let self, self.isStreaming, !self.isTearingDown else { return }
        self.isTearingDown = true
        self.sessionQueue.async { [weak self] in
          self?.teardown()
        }
      }
    }
  }

  @objc private func handleAppWillEnterForeground() {
    DispatchQueue.main.async { [weak self] in
      self?.backgroundGraceTimer?.invalidate()
      self?.backgroundGraceTimer = nil
    }
  }

  // MARK: - React Methods

  @objc func startPreview(
    _ resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    sessionQueue.async { [weak self] in
      guard let self else { return }
      // Already-running fast path: re-post the session-ready notification so
      // any CameraPreviewView mounted *after* the original startPreview (e.g.
      // the Stream screen pushed on top of the Preview screen) can attach
      // its layer to the existing session.
      if self.captureSession?.isRunning == true {
        if let session = self.captureSession {
          DispatchQueue.main.async {
            NotificationCenter.default.post(
              name: NSNotification.Name("StreamingSessionReady"),
              object: session
            )
          }
        }
        resolve(nil)
        return
      }
      do {
        try self.setupCaptureSession(width: 1280, height: 720, fps: 30)
        // Attach the preview layer BEFORE startRunning: post the session-ready
        // notification now so the CameraPreviewView connects its layer to the
        // session while the camera warms up on this queue, rather than waiting
        // for warmup to finish and only then attaching. The first frame then
        // shows the instant it's produced.
        if let session = self.captureSession {
          DispatchQueue.main.async {
            NotificationCenter.default.post(
              name: NSNotification.Name("StreamingSessionReady"),
              object: session
            )
          }
        }
        // No activateAudioSession() here — preview is video-only. Deferring it
        // to startStream removes the slowest serial step from camera cold start.
        self.captureSession?.startRunning()
        resolve(nil)
      } catch {
        reject("PREVIEW_FAIL", error.localizedDescription, error)
      }
    }
  }

  @objc func startStream(
    _ rtmpUrl: String,
    width: NSNumber,
    height: NSNumber,
    fps: NSNumber,
    bitrate: NSNumber,
    audioSampleRate: NSNumber,
    audioBitrate: NSNumber,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    sessionQueue.async { [weak self] in
      guard let self else { return }
      do {
        // Audio is only needed once we go live. Activating the audio session
        // here (not during preview) keeps camera cold-start fast, and covers
        // both the fresh-session and preview-reuse paths below.
        self.activateAudioSession()
        self.currentRtmpUrl = rtmpUrl
        self.currentBitrate = bitrate.intValue
        self.effectiveBitrate = bitrate.intValue
        self.stableTicks = 0
        self.currentVideoWidth = width.intValue
        self.currentVideoHeight = height.intValue
        self.currentFps = fps.intValue
        if self.captureSession?.isRunning != true {
          try self.setupCaptureSession(width: width.intValue, height: height.intValue, fps: fps.intValue)
          // Fresh session: attach the mic before startRunning so the session
          // spins up once with both inputs.
          self.attachAudioIfNeeded()
          self.captureSession?.startRunning()
          if let session = self.captureSession {
            DispatchQueue.main.async {
              NotificationCenter.default.post(
                name: NSNotification.Name("StreamingSessionReady"),
                object: session
              )
            }
          }
        } else {
          // Preview-reuse path: the running session is video-only (fast cold
          // start) — add the mic now that we're actually going live.
          self.attachAudioIfNeeded()
        }
        self.setupHaishinKit(rtmpUrl: rtmpUrl, width: width.intValue, height: height.intValue,
                             fps: fps.intValue, bitrate: bitrate.intValue,
                             audioSampleRate: audioSampleRate.intValue, audioBitrate: audioBitrate.intValue)
        resolve(nil)
      } catch {
        reject("START_FAIL", error.localizedDescription, error)
      }
    }
  }

  // Enable/disable the adaptive bitrate ladder. Call before startStream; safe
  // to call any time. When disabled the encoder holds the target bitrate.
  @objc func setAdaptiveEnabled(_ enabled: Bool) {
    sessionQueue.async { [weak self] in
      self?.adaptiveEnabled = enabled
      Self.log("adaptiveEnabled = \(enabled)")
    }
  }

  // Mute/unmute the mic on the live stream.
  @objc func setMuted(_ value: Bool) {
    sessionQueue.async { [weak self] in
      self?.muted = value
      Self.log("muted = \(value)")
    }
  }

  // Toggle the back-camera torch ("flash"). No-op on devices/cameras without
  // a torch (e.g. the front camera).
  @objc func setTorch(_ on: Bool) {
    sessionQueue.async { [weak self] in
      guard let device = self?.videoDeviceInput?.device, device.hasTorch else { return }
      do {
        try device.lockForConfiguration()
        device.torchMode = on ? .on : .off
        device.unlockForConfiguration()
        Self.log("torch = \(on)")
      } catch {
        Self.log("torch toggle failed: \(error)")
      }
    }
  }

  // Adds a secondary RTMP destination that receives the same encoded stream.
  // Each secondary spins up its own RTMPStream (and therefore its own encoder),
  // so total CPU cost scales linearly with the number of destinations. Capped
  // at maxSecondaries (currently 2) to avoid thermal collapse on iPhones.
  @objc func addSecondaryDestination(
    _ rtmpUrl: String,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    sessionQueue.async { [weak self] in
      guard let self else { return }
      if !self.isStreaming {
        reject("NOT_STREAMING", "Primary stream is not running", nil)
        return
      }
      if self.secondaryStreams.count >= Self.maxSecondaries {
        reject("MAX_DESTINATIONS", "At most \(Self.maxSecondaries) secondary destinations are allowed", nil)
        return
      }
      let (appUrl, streamKey) = Self.splitRtmpUrl(rtmpUrl)
      let connection = RTMPConnection()
      let stream = RTMPStream(connection: connection)
      let width = self.currentVideoWidth
      let height = self.currentVideoHeight
      let target = self.effectiveBitrate

      Task {
        // Match the primary's encoder settings so visual quality is consistent.
        await stream.setVideoSettings(VideoCodecSettings(
          videoSize: CGSize(width: width, height: height),
          bitRate: target,
          profileLevel: kVTProfileLevel_H264_Baseline_AutoLevel as String,
          maxKeyFrameIntervalDuration: 1
        ))
        await stream.setAudioSettings(AudioCodecSettings(bitRate: 128_000))
        Self.log("secondary[\(self.secondaryStreams.count)] settings applied → \(appUrl)")
      }

      // Watch the secondary's connection status. We only log here — primary
      // drives the JS-visible state. A secondary failure is surfaced via
      // onStreamError with destination=secondary so the UI can warn.
      Task { [weak self] in
        guard let self else { return }
        let statusStream = await connection.status
        for await status in statusStream {
          Self.log("secondary RTMP status code=\(status.code) desc=\(status.description)")
          if status.code == RTMPConnection.Code.connectSuccess.rawValue {
            do {
              try await stream.publish(streamKey)
              Self.log("secondary publish OK → \(appUrl)")
            } catch {
              Self.log("secondary publish failed: \(error)")
              self.sendEvent(withName: "onStreamError",
                             body: ["message": "Simulcast destination failed: \(error.localizedDescription)",
                                    "destination": "secondary"])
            }
          }
        }
      }

      // Track the secondary so captureOutput fans out frames to it.
      self.secondaryStreams.append((connection: connection, stream: stream,
                                     appUrl: appUrl, key: streamKey))

      Task {
        do {
          try await connection.connect(appUrl)
          Self.log("secondary connect OK → \(appUrl)")
          resolve(nil)
        } catch {
          Self.log("secondary connect threw: \(error)")
          reject("SECONDARY_CONNECT_FAIL", error.localizedDescription, error)
        }
      }
    }
  }

  @objc func stopStream(_ resolve: @escaping RCTPromiseResolveBlock,
                        reject: @escaping RCTPromiseRejectBlock) {
    sessionQueue.async { [weak self] in
      guard let self else { resolve(nil); return }
      self.isTearingDown = true
      self.teardown()
      resolve(nil)
    }
  }

  @objc func updateOverlay(_ base64Png: String) {
    guard
      let data = Data(base64Encoded: base64Png, options: .ignoreUnknownCharacters),
      let uiImage = UIImage(data: data),
      let cgImage = uiImage.cgImage
    else { return }
    overlayImage = CIImage(cgImage: cgImage)
  }

  @objc func setOverlayVisible(_ visible: Bool) {
    overlayVisible = visible
  }

  // 6-point anchor for where the overlay PNG is composited on each frame.
  // Anything outside the known set falls back to bottom-left (the historical
  // default). Cheap to call repeatedly — only the property is updated; the
  // translation is recomputed per-frame in compositeOverlay.
  @objc func setOverlayPosition(_ anchor: NSString) {
    overlayPosition = anchor as String
  }

  // Flip between back and front camera. Re-attaches AVCaptureDeviceInput on
  // the live capture session — the running streaming pipeline keeps going,
  // it just sees a new video source. The preview view is bound to the session
  // so it picks up the new feed automatically.
  @objc func switchCamera(
    _ resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    sessionQueue.async { [weak self] in
      guard let self, let session = self.captureSession else {
        reject("NO_SESSION", "Camera session not active", nil)
        return
      }
      let nextPosition: AVCaptureDevice.Position =
        self.currentCameraPosition == .back ? .front : .back
      guard let newDevice = AVCaptureDevice.default(
        .builtInWideAngleCamera, for: .video, position: nextPosition),
            let newInput = try? AVCaptureDeviceInput(device: newDevice)
      else {
        reject("NO_DEVICE", "Camera not available for position \(nextPosition.rawValue)", nil)
        return
      }
      session.beginConfiguration()
      if let oldInput = self.videoDeviceInput {
        session.removeInput(oldInput)
      }
      if session.canAddInput(newInput) {
        session.addInput(newInput)
        self.videoDeviceInput = newInput
        self.currentCameraPosition = nextPosition
        // Front cameras deliver a mirrored feed; flip orientation accordingly.
        if let connection = self.videoOutput?.connection(with: .video),
           connection.isVideoOrientationSupported {
          connection.videoOrientation = .landscapeRight
          if connection.isVideoMirroringSupported {
            connection.automaticallyAdjustsVideoMirroring = false
            connection.isVideoMirrored = (nextPosition == .front)
          }
        }
        // Restore fps clamp on the new device.
        try? newDevice.lockForConfiguration()
        newDevice.activeVideoMinFrameDuration = CMTime(value: 1, timescale: CMTimeScale(self.currentFps))
        newDevice.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: CMTimeScale(self.currentFps))
        newDevice.unlockForConfiguration()
        session.commitConfiguration()
        resolve(nil)
      } else {
        session.commitConfiguration()
        reject("ADD_INPUT_FAIL", "Could not add new camera input", nil)
      }
    }
  }

  // Tap-to-focus. (x, y) are normalized 0..1 in the preview's coordinate space
  // where (0, 0) is top-left of the visible preview. We map that to the
  // device's focus point of interest.
  @objc func focusAt(_ x: NSNumber, y: NSNumber) {
    sessionQueue.async { [weak self] in
      guard let device = self?.videoDeviceInput?.device else { return }
      let point = CGPoint(x: CGFloat(x.doubleValue), y: CGFloat(y.doubleValue))
      do {
        try device.lockForConfiguration()
        if device.isFocusPointOfInterestSupported {
          device.focusPointOfInterest = point
        }
        if device.isFocusModeSupported(.autoFocus) {
          device.focusMode = .autoFocus
        }
        if device.isExposurePointOfInterestSupported {
          device.exposurePointOfInterest = point
        }
        if device.isExposureModeSupported(.autoExpose) {
          device.exposureMode = .autoExpose
        }
        device.unlockForConfiguration()
      } catch {
        Self.log("focusAt failed: \(error)")
      }
    }
  }

  // Pinch-to-zoom. factor is the absolute zoom factor (1.0 = no zoom).
  // Clamped to the device's reported min/max — going beyond that throws.
  @objc func setZoom(_ factor: NSNumber) {
    sessionQueue.async { [weak self] in
      guard let device = self?.videoDeviceInput?.device else { return }
      let requested = CGFloat(factor.doubleValue)
      let clamped = max(device.minAvailableVideoZoomFactor,
                        min(device.maxAvailableVideoZoomFactor, requested))
      do {
        try device.lockForConfiguration()
        device.videoZoomFactor = clamped
        device.unlockForConfiguration()
      } catch {
        Self.log("setZoom failed: \(error)")
      }
    }
  }

  @objc override func addListener(_ eventName: String) { super.addListener(eventName) }
  @objc override func removeListeners(_ count: Double) { super.removeListeners(count) }

  // MARK: - AVCaptureVideoDataOutput / AVCaptureAudioDataOutput Delegate
  //
  // Both delegates share the same `captureOutput(_:didOutput:from:)` signature,
  // so we differentiate by the output type. Audio buffers go straight to the
  // RTMP stream (no compositing). Video buffers get the scoreboard overlay
  // burned in before being appended.

  func captureOutput(_ output: AVCaptureOutput,
                     didOutput sampleBuffer: CMSampleBuffer,
                     from connection: AVCaptureConnection) {
    guard isStreaming else { return }
    guard let stream = rtmpStream else { return }

    if output is AVCaptureAudioDataOutput {
      // Live mute — drop mic frames before they reach the encoder.
      if self.muted { return }
      // HaishinKit 2.x's RTMPStream.append(CMSampleBuffer) only routes media
      // type `.video` — audio sample buffers hit `default: break` and are
      // silently dropped. YouTube ingest won't go "live" until it sees audio,
      // so we convert to AVAudioPCMBuffer and call the AVAudioBuffer overload,
      // which routes through HKOutgoingStream's audio codec.
      guard let (pcm, when) = Self.makePCMBuffer(from: sampleBuffer) else { return }
      audioFramesAppended += 1
      emitAudioLevelIfDue(from: pcm)
      let secondaries = self.secondaryStreams.map { $0.stream }
      Task {
        await stream.append(pcm, when: when)
        for sec in secondaries {
          await sec.append(pcm, when: when)
        }
      }
      return
    }

    guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    let composited = compositeOverlay(onto: pixelBuffer, from: sampleBuffer)
    videoFramesAppended += 1
    let secondaries = self.secondaryStreams.map { $0.stream }
    Task {
      await stream.append(composited)
      for sec in secondaries {
        await sec.append(composited)
      }
    }
  }

  // Computes a normalized peak level (0..1) from the PCM buffer and emits an
  // onAudioLevel event, throttled to ~10 Hz. Supports float32 and int16
  // interleaved or planar layouts — the iOS capture mic delivers either,
  // depending on the device.
  private func emitAudioLevelIfDue(from pcm: AVAudioPCMBuffer) {
    let now = Date().timeIntervalSince1970
    guard now - lastAudioLevelEmit >= Self.audioLevelEmitInterval else { return }
    let frames = Int(pcm.frameLength)
    let channels = Int(pcm.format.channelCount)
    guard frames > 0, channels > 0 else { return }
    var peak: Float = 0
    if let floatChannels = pcm.floatChannelData {
      for c in 0..<channels {
        let ptr = floatChannels[c]
        for i in 0..<frames {
          let v = abs(ptr[i])
          if v > peak { peak = v }
        }
      }
    } else if let int16Channels = pcm.int16ChannelData {
      for c in 0..<channels {
        let ptr = int16Channels[c]
        for i in 0..<frames {
          let v = abs(Float(ptr[i])) / 32768.0
          if v > peak { peak = v }
        }
      }
    } else {
      return
    }
    lastAudioLevelEmit = now
    let level = min(max(peak, 0), 1)
    DispatchQueue.main.async { [weak self] in
      self?.sendEvent(withName: "onAudioLevel", body: ["level": level])
    }
  }

  // Converts an audio CMSampleBuffer from AVCaptureAudioDataOutput into an
  // AVAudioPCMBuffer + AVAudioTime suitable for RTMPStream.append(_:when:).
  private static func makePCMBuffer(from sampleBuffer: CMSampleBuffer)
    -> (AVAudioPCMBuffer, AVAudioTime)? {
    guard
      CMSampleBufferDataIsReady(sampleBuffer),
      let formatDescription = CMSampleBufferGetFormatDescription(sampleBuffer),
      let asbdPtr = CMAudioFormatDescriptionGetStreamBasicDescription(formatDescription)
    else { return nil }
    var asbd = asbdPtr.pointee
    guard let format = AVAudioFormat(streamDescription: &asbd) else { return nil }
    let frameCount = AVAudioFrameCount(CMSampleBufferGetNumSamples(sampleBuffer))
    guard frameCount > 0,
          let pcm = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frameCount)
    else { return nil }
    pcm.frameLength = frameCount
    let status = CMSampleBufferCopyPCMDataIntoAudioBufferList(
      sampleBuffer,
      at: 0,
      frameCount: Int32(frameCount),
      into: pcm.mutableAudioBufferList
    )
    guard status == noErr else { return nil }
    let pts = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
    let sampleTime = AVAudioFramePosition(
      pts.timescale > 0
        ? Double(pts.value) * format.sampleRate / Double(pts.timescale)
        : 0
    )
    let when = AVAudioTime(sampleTime: sampleTime, atRate: format.sampleRate)
    return (pcm, when)
  }

  // MARK: - CISourceOverCompositing overlay

  private func compositeOverlay(onto pixelBuffer: CVPixelBuffer,
                                from sampleBuffer: CMSampleBuffer) -> CMSampleBuffer {
    guard overlayVisible, let overlay = overlayImage else { return sampleBuffer }
    let frameImage = CIImage(cvPixelBuffer: pixelBuffer)
    let extent = frameImage.extent

    // Full-frame ("fill") mode: the overlay PNG is a complete 16:9 canvas with
    // every layer already positioned inside it (the overlay STACK compositor),
    // so scale it to cover the frame edge-to-edge rather than the 35%+anchor
    // model below. Aspect matches the encoded frame, so width-fill fills height.
    if overlayPosition == "fill" {
      let s = extent.width / overlay.extent.width
      let scaledOverlay = overlay
        .transformed(by: CGAffineTransform(scaleX: s, y: s))
        .transformed(by: CGAffineTransform(translationX: extent.minX, y: extent.minY))
      guard let fillFilter = CIFilter(name: "CISourceOverCompositing") else { return sampleBuffer }
      fillFilter.setValue(scaledOverlay, forKey: kCIInputImageKey)
      fillFilter.setValue(frameImage, forKey: kCIInputBackgroundImageKey)
      guard let fillOutput = fillFilter.outputImage else { return sampleBuffer }
      ciContext.render(fillOutput, to: pixelBuffer, bounds: extent, colorSpace: CGColorSpaceCreateDeviceRGB())
      return sampleBuffer
    }

    let scale = (extent.width * 0.35) / overlay.extent.width
    let oW = overlay.extent.width * scale
    let oH = overlay.extent.height * scale
    // Horizontal/vertical edge padding as a fraction of the frame.
    let padX = extent.width * 0.02
    let padY = extent.height * 0.04
    // CoreImage origin is bottom-left, so "top" anchors have a larger y.
    let xLeft   = extent.minX + padX
    let xCenter = extent.minX + (extent.width - oW) / 2
    let xRight  = extent.minX + extent.width - oW - padX
    let yTop    = extent.minY + extent.height - oH - padY
    let yBottom = extent.minY + padY
    let tx: CGFloat
    let ty: CGFloat
    switch overlayPosition {
    case "top-left":      tx = xLeft;   ty = yTop
    case "top-center":    tx = xCenter; ty = yTop
    case "top-right":     tx = xRight;  ty = yTop
    case "bottom-center": tx = xCenter; ty = yBottom
    case "bottom-right":  tx = xRight;  ty = yBottom
    default:              tx = xLeft;   ty = yBottom // bottom-left + fallback
    }
    let scaledOverlay = overlay
      .transformed(by: CGAffineTransform(scaleX: scale, y: scale))
      .transformed(by: CGAffineTransform(translationX: tx, y: ty))
    guard let filter = CIFilter(name: "CISourceOverCompositing") else { return sampleBuffer }
    filter.setValue(scaledOverlay, forKey: kCIInputImageKey)
    filter.setValue(frameImage, forKey: kCIInputBackgroundImageKey)
    guard let output = filter.outputImage else { return sampleBuffer }
    ciContext.render(output, to: pixelBuffer, bounds: extent, colorSpace: CGColorSpaceCreateDeviceRGB())
    return sampleBuffer
  }

  // MARK: - Capture Session Setup

  // Activate an audio session that allows simultaneous record+playback.
  // Without this, AVCaptureSession can attach the mic input but never
  // actually deliver audio sample buffers — so this MUST run before going
  // live. It is intentionally NOT called during preview: setActive(true)
  // with Bluetooth routing is a slow, blocking call, and preview needs no
  // audio, so keeping it out of the preview path is what makes the camera
  // appear quickly. startStream() calls this for both the fresh-session and
  // preview-reuse paths.
  //
  // .mixWithOthers conflicts with .videoRecording mode (causes FigAudioSession
  // err=-19224 / FigCaptureSourceRemote err=-17281). .allowBluetooth uses HFP
  // (low-quality mic+output); .allowBluetoothA2DP routes high-quality output
  // to BT headphones while still letting the wired/built-in mic capture.
  private func activateAudioSession() {
    do {
      let audioSession = AVAudioSession.sharedInstance()
      try audioSession.setCategory(.playAndRecord,
                                   mode: .videoRecording,
                                   options: [.defaultToSpeaker, .allowBluetoothA2DP])
      try audioSession.setActive(true, options: [.notifyOthersOnDeactivation])
      Self.log("AVAudioSession activated for recording")
    } catch {
      Self.log("AVAudioSession setup failed: \(error) — continuing without audio")
    }
  }

  // Camera-only session setup. The mic is deliberately NOT attached here:
  // adding an audio input makes AVCaptureSession activate + route an audio
  // session during startRunning (Bluetooth HFP negotiation alone can take
  // several seconds), which was the bulk of the 6–8s black-camera delay when
  // entering the live screen. Audio is attached lazily by attachAudioIfNeeded
  // when the user actually goes live.
  private func setupCaptureSession(width: Int, height: Int, fps: Int) throws {
    let session = AVCaptureSession()
    session.beginConfiguration()
    guard
      let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: currentCameraPosition),
      let videoInput = try? AVCaptureDeviceInput(device: device),
      session.canAddInput(videoInput)
    else { throw NSError(domain: "StreamingModule", code: 1,
                         userInfo: [NSLocalizedDescriptionKey: "Camera unavailable"]) }
    session.addInput(videoInput)
    self.videoDeviceInput = videoInput
    let output = AVCaptureVideoDataOutput()
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    output.setSampleBufferDelegate(self, queue: sessionQueue)
    output.alwaysDiscardsLateVideoFrames = true
    if session.canAddOutput(output) { session.addOutput(output) }
    session.commitConfiguration()
    self.captureSession = session
    // Expose the session so a CameraPreviewView that mounts *after* the
    // session-ready notification fired can still attach its layer (see
    // CameraPreviewView.didMoveToWindow).
    Self.activeSession = session
    self.videoOutput = output
    // Force landscape orientation on the data output connection
    if let connection = output.connection(with: .video),
       connection.isVideoOrientationSupported {
      connection.videoOrientation = .landscapeRight
    }
    try device.lockForConfiguration()
    device.activeVideoMinFrameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
    device.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
    device.unlockForConfiguration()
  }

  // Attach mic input + audio sample-buffer output to the (running) session.
  // Called from startStream only — see setupCaptureSession for why the mic
  // must stay out of the preview path. Idempotent: audioOutput is the guard.
  private func attachAudioIfNeeded() {
    guard let session = captureSession, audioOutput == nil else { return }
    session.beginConfiguration()
    if let audioDevice = AVCaptureDevice.default(for: .audio),
       let audioInput = try? AVCaptureDeviceInput(device: audioDevice),
       session.canAddInput(audioInput) {
      session.addInput(audioInput)
      // Audio sample buffer output. Without this, the audio input is added to
      // the session but no audio frames ever reach the RTMP stream.
      let aOutput = AVCaptureAudioDataOutput()
      aOutput.setSampleBufferDelegate(self, queue: sessionQueue)
      if session.canAddOutput(aOutput) {
        session.addOutput(aOutput)
        self.audioOutput = aOutput
        Self.log("audio input + output attached")
      } else {
        Self.log("could not add audio output to capture session")
      }
    } else {
      Self.log("could not attach mic input to capture session")
    }
    session.commitConfiguration()
  }

  // MARK: - HaishinKit Setup

  private func setupHaishinKit(rtmpUrl: String, width: Int, height: Int, fps: Int,
                                bitrate: Int, audioSampleRate: Int, audioBitrate: Int) {
    let connection = RTMPConnection()
    let stream = RTMPStream(connection: connection)
    self.rtmpConnection = connection
    self.rtmpStream = stream

    // RTMP requires the app URL and stream key to be sent separately:
    // connect() takes everything up to the app name, publish() takes the key.
    // Passing the full URL to connect() makes YouTube's ingest wait forever
    // for a valid publish command and silently loops in reconnect.
    let (appUrl, streamKey) = Self.splitRtmpUrl(rtmpUrl)
    self.currentAppUrl = appUrl
    self.currentStreamKey = streamKey
    self.publishFailed = false
    Self.log("setupHaishinKit appUrl=\(appUrl) keyMasked=\(Self.maskKey(streamKey)) size=\(width)x\(height) fps=\(fps) bitrate=\(bitrate)")

    // Low-latency encoder settings:
    //   • Baseline profile — no B-frames, no decoder reordering delay
    //     (~1 frame saved vs. Main, at the cost of ~10% larger bitstream).
    //   • 1s GOP — viewer (and platform ingest) can start decoding sooner;
    //     halving from 2s costs roughly 5–10% extra bitrate.
    // The other three call sites below mirror these values so the adaptive
    // step-down / step-up / secondary code paths stay in lockstep.
    Task {
      await stream.setVideoSettings(VideoCodecSettings(
        videoSize: CGSize(width: width, height: height),
        bitRate: bitrate,
        profileLevel: kVTProfileLevel_H264_Baseline_AutoLevel as String,
        maxKeyFrameIntervalDuration: 1
      ))
      await stream.setAudioSettings(AudioCodecSettings(bitRate: audioBitrate))
      Self.log("codec settings applied")
    }

    // Watch the connection status only for drops/failures AFTER we're live.
    // Publishing itself is driven sequentially right after connect() succeeds
    // (below) — HaishinKit 2.x's documented flow. Driving publish from this
    // status callback (the old approach) mistimed the publish command and got
    // it refused by stricter ingests like Twitch.
    statusTask = Task { [weak self] in
      guard let self else { return }
      let statusStream = await connection.status
      for await status in statusStream {
        guard !Task.isCancelled else { break }
        Self.log("RTMP status code=\(status.code) level=\(status.level) desc=\(status.description)")
        switch status.code {
        case RTMPConnection.Code.connectFailed.rawValue,
             RTMPConnection.Code.connectClosed.rawValue:
          Self.log("connect failed/closed (tearingDown=\(self.isTearingDown), publishFailed=\(self.publishFailed))")
          self.isStreaming = false
          self.stopBitrateMonitor()
          self.sendEvent(withName: "onStreamError", body: ["message": "RTMP \(status.code): \(status.description)"])
          // Don't reconnect during a deliberate stop, or after a publish
          // rejection (the same key will just be rejected again).
          if !self.isTearingDown && !self.publishFailed {
            self.scheduleReconnect()
          }
        default:
          break
        }
      }
    }

    // Connect then publish, sequentially, in one task — the canonical order.
    Task { [weak self] in
      guard let self else { return }
      Self.log("calling connection.connect(\(appUrl))")
      do {
        try await connection.connect(appUrl)
        Self.log("connect OK → publishing with key \(Self.maskKey(self.currentStreamKey))")
        try await stream.publish(self.currentStreamKey)
        Self.log("publish() returned OK")
        self.publishFailed = false
        self.isStreaming = true
        self.reconnectAttempts = 0
        self.sendEvent(withName: "onStreamConnected", body: nil)
        self.startBitrateMonitor()
      } catch {
        // Either the connect failed, or it was accepted but publish was refused
        // (bad/disabled key, account not allowed to ingest). Terminal — don't
        // loop on the same key.
        Self.log("connect/publish failed: \(error)")
        self.publishFailed = true
        self.isStreaming = false
        self.sendEvent(withName: "onStreamError",
                       body: ["message": "Could not start the broadcast: \(error.localizedDescription)",
                              "fatal": true])
      }
    }
  }

  private static func log(_ msg: String) {
    // print() writes to stderr which Xcode's debug console reliably captures.
    // NSLog has been unreliable for showing up in the Xcode console in recent
    // iOS versions, so we use both to maximize the chance of seeing output.
    print("[Streaming] \(msg)")
    NSLog("[Streaming] %@", msg)
  }

  private static func maskKey(_ key: String) -> String {
    guard key.count > 6 else { return String(repeating: "*", count: key.count) }
    let start = key.prefix(2)
    let end = key.suffix(2)
    return "\(start)***\(end)(len=\(key.count))"
  }

  // Splits "rtmp://host/app/streamkey" into ("rtmp://host/app", "streamkey").
  // If there's no trailing key segment, returns the whole URL and an empty key.
  private static func splitRtmpUrl(_ url: String) -> (String, String) {
    guard let lastSlash = url.lastIndex(of: "/") else { return (url, "") }
    let afterScheme = url.range(of: "://")
    if let afterScheme, lastSlash <= afterScheme.upperBound { return (url, "") }
    let key = String(url[url.index(after: lastSlash)...])
    let app = String(url[..<lastSlash])
    return (app, key)
  }

  private func teardown() {
    isStreaming = false
    cancelReconnect()
    stopBitrateMonitor()
    statusTask?.cancel()
    statusTask = nil
    captureSession?.stopRunning()
    captureSession = nil
    // audioOutput doubles as the "mic attached" guard in attachAudioIfNeeded —
    // clear it so the next session attaches audio again. videoOutput likewise
    // belongs to the dead session. (activeSession is weak; it clears itself.)
    audioOutput = nil
    videoOutput = nil
    videoDeviceInput = nil
    let stream = rtmpStream
    let connection = rtmpConnection
    let secondaries = secondaryStreams
    rtmpStream = nil
    rtmpConnection = nil
    secondaryStreams = []
    Task { [weak self] in
      try? await stream?.close()
      try? await connection?.close()
      for sec in secondaries {
        try? await sec.stream.close()
        try? await sec.connection.close()
      }
      // Notify JS that the stream is fully torn down so the UI can return
      // to IDLE. Send on the main thread because RCTEventEmitter expects it.
      DispatchQueue.main.async {
        self?.sendEvent(withName: "onStreamDisconnected", body: nil)
        self?.isTearingDown = false
      }
    }
  }

  // MARK: - Reconnect (exponential backoff)

  private func scheduleReconnect() {
    let delay = min(pow(2.0, Double(reconnectAttempts)), 30.0)
    reconnectAttempts += 1
    sendEvent(withName: "onStreamReconnecting", body: ["attempt": reconnectAttempts])
    DispatchQueue.main.async { [weak self] in
      self?.reconnectTimer = Timer.scheduledTimer(withTimeInterval: delay, repeats: false) { [weak self] _ in
        guard let self, let connection = self.rtmpConnection else { return }
        let url = self.currentAppUrl
        Self.log("reconnect attempt → connect(\(url))")
        Task {
          do {
            try await connection.connect(url)
            // Re-publish after reconnecting — publish no longer rides the
            // status callback, so the reconnect path must do it explicitly.
            if let stream = self.rtmpStream {
              try await stream.publish(self.currentStreamKey)
              Self.log("reconnect publish OK")
            }
          } catch {
            Self.log("reconnect connect/publish threw: \(error)")
          }
        }
      }
    }
  }

  private func cancelReconnect() {
    DispatchQueue.main.async { [weak self] in
      self?.reconnectTimer?.invalidate()
      self?.reconnectTimer = nil
      self?.reconnectAttempts = 0
    }
  }

  // MARK: - Bitrate Monitor

  private func startBitrateMonitor() {
    // Capture the time the monitor started so we can give the encoder a
    // warm-up window before reacting. The first I-frame plus AVC config
    // takes ~2s to reach the wire; reacting during that window will
    // mis-fire before YouTube has even seen a viable stream.
    let monitorStart = Date()
    DispatchQueue.main.async { [weak self] in
      self?.bitrateTimer = Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { [weak self] _ in
        guard let self, let stream = self.rtmpStream else { return }
        let target = self.currentBitrate
        let width = self.currentVideoWidth
        let height = self.currentVideoHeight
        let secondsLive = Date().timeIntervalSince(monitorStart)
        let vFrames = self.videoFramesAppended
        let aFrames = self.audioFramesAppended
        Task { [weak self] in
          guard let self else { return }
          let info = await stream.info
          let bps = info.currentBytesPerSecond * 8
          self.sendEvent(withName: "onBitrateUpdate", body: ["bps": bps])
          Self.log("monitor t=\(Int(secondsLive))s bps=\(bps) videoFrames=\(vFrames) audioFrames=\(aFrames) effective=\(self.effectiveBitrate)")
          // Hold off on adapting until the encoder has had time to warm up.
          guard secondsLive > 8, bps > 0 else { return }
          // "Constant" video quality — skip the ladder, hold the target bitrate.
          guard self.adaptiveEnabled else { return }
          let effective = self.effectiveBitrate

          // Step down: wire bps fell well below what the encoder is configured to send.
          if bps < Int(Double(effective) * Self.downThreshold) {
            let next = max(Int(Double(effective) * Self.stepDown), Self.minBitrate)
            if next < effective {
              self.effectiveBitrate = next
              self.stableTicks = 0
              Self.log("step down: effective \(effective) → \(next) (bps=\(bps))")
              self.sendEvent(withName: "onThermalThrottle", body: ["throttled": true])
              await stream.setVideoSettings(VideoCodecSettings(
                videoSize: CGSize(width: width, height: height),
                bitRate: next,
                profileLevel: kVTProfileLevel_H264_Baseline_AutoLevel as String,
                maxKeyFrameIntervalDuration: 1
              ))
            }
            return
          }

          // Step up: bps is healthy AND we've been throttled below target.
          if bps >= Int(Double(effective) * Self.upThreshold), effective < target {
            self.stableTicks += 1
            if self.stableTicks >= Self.stableTicksRequired {
              let next = min(Int(Double(effective) * Self.stepUp), target)
              if next > effective {
                self.effectiveBitrate = next
                self.stableTicks = 0
                Self.log("step up: effective \(effective) → \(next) (bps=\(bps))")
                // Notify JS that throttle is clearing (or fully clear if we hit target).
                self.sendEvent(withName: "onThermalThrottle", body: ["throttled": next < target])
                await stream.setVideoSettings(VideoCodecSettings(
                  videoSize: CGSize(width: width, height: height),
                  bitRate: next,
                  profileLevel: kVTProfileLevel_H264_Baseline_AutoLevel as String,
                  maxKeyFrameIntervalDuration: 1
                ))
              }
            }
            return
          }

          // Bps in the middle band — neither degrading nor confidently recovering.
          self.stableTicks = 0
        }
      }
    }
  }

  private func stopBitrateMonitor() {
    DispatchQueue.main.async { [weak self] in
      self?.bitrateTimer?.invalidate()
      self?.bitrateTimer = nil
    }
  }

  @objc func lockOrientation(_ orientation: NSString) {
    DispatchQueue.main.async {
      let mask: UIInterfaceOrientationMask
      if orientation == "landscape" {
        mask = .landscapeRight
      } else {
        mask = .portrait
      }
      
      AppDelegate.orientationLock = mask
      
      if #available(iOS 16.0, *) {
        if let windowScene = UIApplication.shared.connectedScenes.first as? UIWindowScene {
          windowScene.requestGeometryUpdate(.iOS(interfaceOrientations: mask)) { error in
            print("Geometry update failed: \(error)")
          }
        }
      } else {
        let value = mask == .portrait ? UIInterfaceOrientation.portrait.rawValue : UIInterfaceOrientation.landscapeRight.rawValue
        UIDevice.current.setValue(value, forKey: "orientation")
        UIViewController.attemptRotationToDeviceOrientation()
      }
    }
  }
}
