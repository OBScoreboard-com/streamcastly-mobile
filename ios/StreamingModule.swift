import Foundation
import AVFoundation
import CoreImage
import Photos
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

  // THE ZOOM BASE — the single most confusing thing about multi-lens iPhones.
  //
  // We now open a *virtual* device (triple / dual-wide) rather than the bare
  // wide-angle one, because that is the only way to reach the 0.5x ultra-wide
  // and the 3x/5x tele at all. The catch: on a virtual device
  // `videoZoomFactor == 1.0` means the WIDEST constituent lens, so on any phone
  // with an ultra-wide, "1.0" is the 0.5x shot — not the 1x the user means.
  //
  // So we record the device zoom factor at which the ordinary wide-angle lens
  // takes over and treat THAT as 1x. Every factor crossing the JS bridge is a
  // user-facing display factor (0.5, 1, 2, 5); this converts to and from the
  // device's own scale. Without it, opening a virtual device would silently
  // change the default framing of every broadcast to ultra-wide.
  private var zoomBaseFactor: CGFloat = 1.0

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

  // Which way the capture connection feeds frames. Portrait broadcasts encode a
  // transposed frame (720x1080 rather than 1280x720), and the capture
  // connection has to agree with the encoder or every frame arrives rotated —
  // the overlay would then be composited against a sideways picture.
  //
  // Set from JS via lockOrientation, which App.js already calls with the
  // stream's own orientation on the way into the live screen. That happens
  // BEFORE startPreview, so the preview is upright from the first frame rather
  // than snapping round when the encoder starts. Side-aware: a broadcast
  // started while holding the phone with the notch on either side captures
  // right-side-up (PRISM-style "match how you hold it").
  private var captureOrientationValue: AVCaptureVideoOrientation = .landscapeRight

  private var captureVideoOrientation: AVCaptureVideoOrientation {
    captureOrientationValue
  }

  /// Applies the current orientation to the live capture connection. Safe to
  /// call at any time; a no-op when there is no session yet.
  private func applyCaptureOrientation() {
    guard let connection = videoOutput?.connection(with: .video),
          connection.isVideoOrientationSupported else { return }
    connection.videoOrientation = captureVideoOrientation
  }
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

  // MARK: - Local recording ("Save video after streaming")
  //
  // Armed by setLocalRecording BEFORE startStream; the AVAssetWriter starts
  // lazily on the first composited video frame after publish succeeds, so the
  // file contains exactly what the broadcast contains (overlay burned in, mute
  // respected). Finalised in teardown and saved to the photo library.
  // Recording failures never fail the stream — they log and emit
  // onRecordingSaved {success:false} at worst.
  private var recordingEnabled = false
  private var assetWriter: AVAssetWriter?
  private var writerVideoInput: AVAssetWriterInput?
  private var writerAudioInput: AVAssetWriterInput?
  private var writerSessionStarted = false
  private var recordingURL: URL?
  private var recordingFailed = false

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
      "onRecordingSaved",
      "onDeviceOrientation",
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
          // Fresh session: attach the mic and the video output before
          // startRunning so the session spins up once, complete.
          self.attachAudioIfNeeded()
          self.attachVideoOutputIfNeeded()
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
          // PREVIEW-REUSE PATH. The running session was built for a preview:
          // no mic, no video output, and — the part that was silently wrong —
          // the preview's own 720p/30 quality. Nothing used to re-apply the
          // broadcast's numbers here, so a 1080p60 stream reused a 720p30
          // capture and was upscaled and frame-doubled without a word. Bring
          // the session up to what was actually asked for, then attach the two
          // things a broadcast needs and a preview does not.
          if let session = self.captureSession {
            session.beginConfiguration()
            Self.applyPreset(to: session, width: width.intValue, height: height.intValue)
            session.commitConfiguration()
          }
          self.applyFrameRate(fps.intValue)
          self.attachAudioIfNeeded()
          self.attachVideoOutputIfNeeded()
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

  // Arm/disarm local recording. Call before startStream; the writer itself
  // starts with the first live frame and stops with the stream.
  @objc func setLocalRecording(_ enabled: Bool) {
    sessionQueue.async { [weak self] in
      self?.recordingEnabled = enabled
      Self.log("localRecording = \(enabled)")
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
      guard let newDevice = Self.bestCamera(for: nextPosition),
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
          connection.videoOrientation = self.captureVideoOrientation
          if connection.isVideoMirroringSupported {
            connection.automaticallyAdjustsVideoMirroring = false
            connection.isVideoMirrored = (nextPosition == .front)
          }
        }
        // The front camera has a different lens set (usually one lens), so the
        // base has to be recomputed or setZoom would scale against the back
        // camera's ultra-wide offset.
        self.zoomBaseFactor = Self.wideBaseZoom(for: newDevice)
        // Restore fps clamp on the new device.
        try? newDevice.lockForConfiguration()
        newDevice.activeVideoMinFrameDuration = CMTime(value: 1, timescale: CMTimeScale(self.currentFps))
        newDevice.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: CMTimeScale(self.currentFps))
        newDevice.videoZoomFactor = max(newDevice.minAvailableVideoZoomFactor,
                                        min(newDevice.maxAvailableVideoZoomFactor, self.zoomBaseFactor))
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

  // Pinch-to-zoom. `factor` is a USER-FACING factor (1.0 = the normal wide
  // shot, 0.5 = ultra-wide), converted to the device's own scale via
  // zoomBaseFactor — see the property comment for why those differ.
  @objc func setZoom(_ factor: NSNumber) {
    sessionQueue.async { [weak self] in
      guard let self, let device = self.videoDeviceInput?.device else { return }
      let requested = CGFloat(factor.doubleValue) * self.zoomBaseFactor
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

  // MARK: - Camera Pro (manual controls)

  // Exposure compensation. JS sends a normalised -1..1 value which is mapped
  // onto the device's own EV-bias range, so the slider means the same thing on
  // every phone (and on Android, which does the same mapping).
  @objc func setExposureCompensation(_ value: NSNumber) {
    sessionQueue.async { [weak self] in
      guard let self, let device = self.videoDeviceInput?.device else { return }
      let clamped = Float(max(-1.0, min(1.0, value.doubleValue)))
      let bias = clamped >= 0
        ? clamped * device.maxExposureTargetBias
        : -clamped * device.minExposureTargetBias
      do {
        try device.lockForConfiguration()
        device.setExposureTargetBias(bias, completionHandler: nil)
        device.unlockForConfiguration()
      } catch {
        Self.log("setExposureCompensation failed: \(error)")
      }
    }
  }

  // "auto" = continuous autofocus; anything else locks focus where it is —
  // the classic court-side move once the shot is framed, so a player walking
  // through the foreground can't yank focus off the court.
  @objc func setFocusMode(_ mode: NSString) {
    sessionQueue.async { [weak self] in
      guard let device = self?.videoDeviceInput?.device else { return }
      do {
        try device.lockForConfiguration()
        if mode == "auto" {
          if device.isFocusModeSupported(.continuousAutoFocus) {
            device.focusMode = .continuousAutoFocus
          }
          if device.isExposureModeSupported(.continuousAutoExposure) {
            device.exposureMode = .continuousAutoExposure
          }
        } else if device.isFocusModeSupported(.locked) {
          device.focusMode = .locked
        }
        device.unlockForConfiguration()
        Self.log("focusMode = \(mode)")
      } catch {
        Self.log("setFocusMode failed: \(error)")
      }
    }
  }

  // White-balance presets. "auto" restores continuous AWB; the named presets
  // lock device gains derived from a colour temperature, which is what keeps
  // an indoor court from pumping between orange and blue as play crosses the
  // frame.
  @objc func setWhiteBalance(_ mode: NSString) {
    sessionQueue.async { [weak self] in
      guard let device = self?.videoDeviceInput?.device else { return }
      do {
        try device.lockForConfiguration()
        defer { device.unlockForConfiguration() }
        if mode == "auto" {
          if device.isWhiteBalanceModeSupported(.continuousAutoWhiteBalance) {
            device.whiteBalanceMode = .continuousAutoWhiteBalance
          }
          return
        }
        guard device.isWhiteBalanceModeSupported(.locked),
              device.isLockingWhiteBalanceWithCustomDeviceGainsSupported else { return }
        let temps: [String: Float] = [
          "tungsten": 3200, "fluorescent": 4200, "daylight": 5500, "cloudy": 6500,
        ]
        guard let kelvin = temps[mode as String] else { return }
        let tt = AVCaptureDevice.WhiteBalanceTemperatureAndTintValues(temperature: kelvin, tint: 0)
        var gains = device.deviceWhiteBalanceGains(for: tt)
        let maxGain = device.maxWhiteBalanceGain
        gains.redGain = max(1.0, min(maxGain, gains.redGain))
        gains.greenGain = max(1.0, min(maxGain, gains.greenGain))
        gains.blueGain = max(1.0, min(maxGain, gains.blueGain))
        device.setWhiteBalanceModeLocked(with: gains, completionHandler: nil)
        Self.log("whiteBalance = \(mode) (\(kelvin)K)")
      } catch {
        Self.log("setWhiteBalance failed: \(error)")
      }
    }
  }

  // MARK: - Camera selection & capabilities

  /// The best capture device for a position: a virtual multi-lens device when
  /// the hardware has one, falling back to the plain wide angle.
  ///
  /// Ordered widest-capability first. A virtual device is what makes optical
  /// lens switching possible at all — AVFoundation handles the handover between
  /// physical lenses as `videoZoomFactor` crosses the switch-over points, which
  /// is both smoother and better-exposed than swapping AVCaptureDeviceInputs.
  private static func bestCamera(for position: AVCaptureDevice.Position) -> AVCaptureDevice? {
    let types: [AVCaptureDevice.DeviceType] = [
      .builtInTripleCamera,     // ultra-wide + wide + tele
      .builtInDualWideCamera,   // ultra-wide + wide
      .builtInDualCamera,       // wide + tele
      .builtInWideAngleCamera,  // wide only — every device has this
    ]
    for t in types {
      if let d = AVCaptureDevice.default(t, for: .video, position: position) { return d }
    }
    return nil
  }

  /// Device zoom factor at which the ordinary wide-angle lens takes over.
  ///
  /// Constituent devices are ordered widest-first, and
  /// `virtualDeviceSwitchOverVideoZoomFactors[i-1]` is the factor at which
  /// constituent `i` engages. So if the wide angle is constituent 0 the base is
  /// 1.0; otherwise it is the switch-over factor that brings it in.
  private static func wideBaseZoom(for device: AVCaptureDevice) -> CGFloat {
    let constituents = device.constituentDevices
    guard !constituents.isEmpty else { return 1.0 }
    guard let wideIndex = constituents.firstIndex(where: { $0.deviceType == .builtInWideAngleCamera })
    else { return 1.0 }
    if wideIndex == 0 { return 1.0 }
    let switchOvers = device.virtualDeviceSwitchOverVideoZoomFactors
    guard wideIndex - 1 < switchOvers.count else { return 1.0 }
    return CGFloat(truncating: switchOvers[wideIndex - 1])
  }

  /// User-facing zoom stops (0.5, 1, 2, …) for a device, one per physical lens.
  private static func lensStops(for device: AVCaptureDevice, base: CGFloat) -> [CGFloat] {
    let constituents = device.constituentDevices
    guard constituents.count > 1 else { return [1.0] }
    let switchOvers = device.virtualDeviceSwitchOverVideoZoomFactors.map { CGFloat(truncating: $0) }
    // Constituent 0 starts at device factor 1.0; constituent i starts at the
    // switch-over factor before it.
    var stops: [CGFloat] = [1.0 / base]
    for f in switchOvers { stops.append(f / base) }
    return stops
  }

  /// Is the SYSTEM rotation lock on?
  ///
  /// UNKNOWABLE ON iOS, and this resolves `nil` to say so rather than guessing.
  /// The Control Centre rotation lock has no public API. The usual inference —
  /// compare `UIDevice.orientation` against the window's interface orientation
  /// and call a mismatch "locked" — does not work in this app, because every
  /// screen except the live one is pinned portrait by the navigator, so the
  /// interface never follows the device whatever the lock is doing. Reporting
  /// `false` would be a guess; reporting `true` would be a lie.
  ///
  /// Android CAN read the flag (Settings.System.ACCELEROMETER_ROTATION), so the
  /// JS side is written to take three answers: true, false, and null.
  @objc func isRotationLocked(
    _ resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    resolve(nil)
  }

  /// What this camera can do, in the same user-facing units `setZoom` takes.
  /// Read once by the viewfinder so it can render the real lens set instead of
  /// a hardcoded 1x/2x pair that is wrong on most modern phones.
  @objc func getCameraCapabilities(
    _ resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    sessionQueue.async { [weak self] in
      guard let self else { return }
      // Prefer the live device; fall back to interrogating the hardware so the
      // viewfinder can lay out its rail before the session is up.
      let device = self.videoDeviceInput?.device
        ?? Self.bestCamera(for: self.currentCameraPosition)
      guard let device else {
        resolve(nil)
        return
      }
      let base = self.videoDeviceInput != nil ? self.zoomBaseFactor : Self.wideBaseZoom(for: device)
      let stops = Self.lensStops(for: device, base: base)
      let hasFront = AVCaptureDevice.default(
        .builtInWideAngleCamera, for: .video, position: .front) != nil

      resolve([
        "minZoom": Double(device.minAvailableVideoZoomFactor / base),
        // Digital zoom runs to absurd factors (100x+); report the real ceiling
        // but JS caps the rail at the optical stops.
        "maxZoom": Double(device.maxAvailableVideoZoomFactor / base),
        "lenses": stops.map { Double($0) },
        "hasTorch": device.hasTorch,
        "hasFrontCamera": hasFront,
        "position": self.currentCameraPosition == .front ? "front" : "back",
        // Camera Pro surface: what the pro strip may render.
        "supportsExposure": true,
        "supportsFocusLock": device.isFocusModeSupported(.locked),
        "supportsWhiteBalance": device.isLockingWhiteBalanceWithCustomDeviceGainsSupported,
      ])
    }
  }

  /// Battery, thermal and disk — the pre-flight signals that are nothing to do
  /// with the network. Read on demand rather than observed: the Go Live screen
  /// polls this only while it is on screen.
  @objc func getDeviceStatus(
    _ resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      // Battery monitoring is off by default and returns -1 until enabled.
      UIDevice.current.isBatteryMonitoringEnabled = true
      let level = UIDevice.current.batteryLevel
      let state = UIDevice.current.batteryState

      let thermal: String
      switch ProcessInfo.processInfo.thermalState {
      case .nominal:  thermal = "nominal"
      case .fair:     thermal = "fair"
      case .serious:  thermal = "serious"
      case .critical: thermal = "critical"
      @unknown default: thermal = "nominal"
      }

      var freeBytes: Double = 0
      if let attrs = try? FileManager.default.attributesOfFileSystem(
        forPath: NSHomeDirectory()),
         let free = attrs[.systemFreeSize] as? NSNumber {
        freeBytes = free.doubleValue
      }

      resolve([
        // -1 means "unknown" on the simulator; pass null rather than a lie.
        "batteryLevel": level < 0 ? NSNull() : Double(level),
        "batteryCharging": state == .charging || state == .full,
        "thermalState": thermal,
        "freeDiskBytes": freeBytes,
      ])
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
      // Live mute — drop mic frames before they reach the encoder (and the
      // local recording, which mirrors the broadcast exactly).
      if self.muted { return }
      appendRecordingAudio(sampleBuffer)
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
    // Record AFTER compositing: compositeOverlay renders into the same pixel
    // buffer, so this sample already carries the burned-in overlay.
    appendRecordingVideo(composited)
    videoFramesAppended += 1
    let secondaries = self.secondaryStreams.map { $0.stream }
    Task {
      await stream.append(composited)
      for sec in secondaries {
        await sec.append(composited)
      }
    }
  }

  // MARK: - Local recording pipeline

  // Lazily creates the writer on the first live video frame. Runs on
  // sessionQueue (the capture delegate queue), like everything below.
  private func appendRecordingVideo(_ sampleBuffer: CMSampleBuffer) {
    guard recordingEnabled, !recordingFailed else { return }
    if assetWriter == nil { startRecordingWriter(firstVideoSample: sampleBuffer) }
    guard let writer = assetWriter, let vInput = writerVideoInput else { return }
    if !writerSessionStarted {
      let pts = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
      writer.startSession(atSourceTime: pts)
      writerSessionStarted = true
    }
    if vInput.isReadyForMoreMediaData {
      vInput.append(sampleBuffer)
    }
    if writer.status == .failed {
      Self.log("recording writer failed: \(String(describing: writer.error)) — recording abandoned")
      recordingFailed = true
      abandonRecording()
    }
  }

  private func appendRecordingAudio(_ sampleBuffer: CMSampleBuffer) {
    // Audio before the writer session started is dropped — the session clock
    // starts on the first video frame so the file never opens on black.
    guard recordingEnabled, !recordingFailed, writerSessionStarted,
          let aInput = writerAudioInput, aInput.isReadyForMoreMediaData else { return }
    aInput.append(sampleBuffer)
  }

  private func startRecordingWriter(firstVideoSample: CMSampleBuffer) {
    guard let pixelBuffer = CMSampleBufferGetImageBuffer(firstVideoSample) else { return }
    // Dimensions come from the actual capture buffer, not the encode target:
    // the capture session runs at its native resolution and AVAssetWriter
    // compresses what it is given. Asking the writer to resize instead would
    // silently stretch if the aspect ever disagreed.
    let w = CVPixelBufferGetWidth(pixelBuffer)
    let h = CVPixelBufferGetHeight(pixelBuffer)
    let url = FileManager.default.temporaryDirectory
      .appendingPathComponent("StreamCastly-\(Int(Date().timeIntervalSince1970)).mp4")
    try? FileManager.default.removeItem(at: url)
    do {
      let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
      let videoSettings: [String: Any] = [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: w,
        AVVideoHeightKey: h,
        AVVideoCompressionPropertiesKey: [
          // The local file can afford a healthier bitrate than the wire; cap
          // at 2x the stream target so files stay shareable.
          AVVideoAverageBitRateKey: min(currentBitrate * 2, 12_000_000),
          AVVideoExpectedSourceFrameRateKey: currentFps,
        ],
      ]
      let vInput = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
      vInput.expectsMediaDataInRealTime = true
      let audioSettings: [String: Any] = [
        AVFormatIDKey: kAudioFormatMPEG4AAC,
        AVSampleRateKey: 44_100,
        AVNumberOfChannelsKey: 1,
        AVEncoderBitRateKey: 128_000,
      ]
      let aInput = AVAssetWriterInput(mediaType: .audio, outputSettings: audioSettings)
      aInput.expectsMediaDataInRealTime = true
      if writer.canAdd(vInput) { writer.add(vInput) }
      if writer.canAdd(aInput) { writer.add(aInput) }
      guard writer.startWriting() else {
        Self.log("recording writer refused to start: \(String(describing: writer.error))")
        recordingFailed = true
        return
      }
      assetWriter = writer
      writerVideoInput = vInput
      writerAudioInput = aInput
      writerSessionStarted = false
      recordingURL = url
      Self.log("recording started → \(url.lastPathComponent) (\(w)x\(h))")
    } catch {
      Self.log("recording writer init failed: \(error)")
      recordingFailed = true
    }
  }

  // Drop the writer without saving (writer error mid-stream).
  private func abandonRecording() {
    let writer = assetWriter
    let url = recordingURL
    assetWriter = nil
    writerVideoInput = nil
    writerAudioInput = nil
    writerSessionStarted = false
    recordingURL = nil
    writer?.cancelWriting()
    if let url { try? FileManager.default.removeItem(at: url) }
    DispatchQueue.main.async { [weak self] in
      self?.sendEvent(withName: "onRecordingSaved",
                      body: ["success": false, "message": "Recording failed and was discarded."])
    }
  }

  // Finalise the file and hand it to the photo library. Called from teardown;
  // safe no-op when nothing was recorded.
  private func finishRecordingIfNeeded() {
    guard let writer = assetWriter, let url = recordingURL else { return }
    let vInput = writerVideoInput
    let aInput = writerAudioInput
    let started = writerSessionStarted
    assetWriter = nil
    writerVideoInput = nil
    writerAudioInput = nil
    writerSessionStarted = false
    recordingURL = nil
    guard started, writer.status == .writing else {
      writer.cancelWriting()
      try? FileManager.default.removeItem(at: url)
      return
    }
    vInput?.markAsFinished()
    aInput?.markAsFinished()
    writer.finishWriting { [weak self] in
      guard writer.status == .completed else {
        Self.log("recording finish failed: \(String(describing: writer.error))")
        try? FileManager.default.removeItem(at: url)
        DispatchQueue.main.async {
          self?.sendEvent(withName: "onRecordingSaved",
                          body: ["success": false, "message": "Recording could not be finalised."])
        }
        return
      }
      Self.log("recording finished, saving to photo library")
      self?.saveRecordingToPhotos(url)
    }
  }

  private func saveRecordingToPhotos(_ url: URL) {
    PHPhotoLibrary.requestAuthorization(for: .addOnly) { [weak self] status in
      guard status == .authorized || status == .limited else {
        Self.log("photo library add permission denied — keeping nothing")
        try? FileManager.default.removeItem(at: url)
        DispatchQueue.main.async {
          self?.sendEvent(withName: "onRecordingSaved",
                          body: ["success": false,
                                 "message": "Allow photo library access to save broadcast recordings."])
        }
        return
      }
      PHPhotoLibrary.shared().performChanges({
        PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
      }) { success, error in
        try? FileManager.default.removeItem(at: url)
        Self.log("recording save → success=\(success) error=\(String(describing: error))")
        DispatchQueue.main.async {
          self?.sendEvent(withName: "onRecordingSaved",
                          body: success
                            ? ["success": true]
                            : ["success": false,
                               "message": "Could not save the recording to your photo library."])
        }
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
      let device = Self.bestCamera(for: currentCameraPosition),
      let videoInput = try? AVCaptureDeviceInput(device: device),
      session.canAddInput(videoInput)
    else { throw NSError(domain: "StreamingModule", code: 1,
                         userInfo: [NSLocalizedDescriptionKey: "Camera unavailable"]) }
    session.addInput(videoInput)
    self.videoDeviceInput = videoInput
    self.zoomBaseFactor = Self.wideBaseZoom(for: device)
    // NO VIDEO DATA OUTPUT HERE — see attachVideoOutputIfNeeded. It is the same
    // rule the mic already follows, for a bigger reason.
    Self.applyPreset(to: session, width: width, height: height)
    session.commitConfiguration()
    self.captureSession = session
    // Expose the session so a CameraPreviewView that mounts *after* the
    // session-ready notification fired can still attach its layer (see
    // CameraPreviewView.didMoveToWindow).
    Self.activeSession = session
    try device.lockForConfiguration()
    device.activeVideoMinFrameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
    device.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
    // Open at the ordinary wide shot. On a virtual device zoom 1.0 is the
    // ultra-wide, so without this every broadcast would silently start much
    // wider than it used to — a framing regression disguised as a zoom feature.
    device.videoZoomFactor = max(device.minAvailableVideoZoomFactor,
                                 min(device.maxAvailableVideoZoomFactor, self.zoomBaseFactor))
    device.unlockForConfiguration()
  }

  /// Session preset for a requested frame size.
  ///
  /// WITHOUT THIS THE SESSION RAN AT `.high`. The preset was never set, and the
  /// `width`/`height` this function's caller has always been handed were simply
  /// unused — so a "720p preview" captured 1080p, and every frame carried ~2.25x
  /// the pixels anything downstream asked for. On a phone that is heat.
  private static func applyPreset(to session: AVCaptureSession, width: Int, height: Int) {
    // The long edge is the one that names the preset: the caller may pass a
    // portrait frame (720x1280) and mean the same capture format as 1280x720.
    let longEdge = max(width, height)
    let wanted: AVCaptureSession.Preset
    switch longEdge {
    case ..<1000: wanted = .hd1280x720
    case ..<1900: wanted = .hd1920x1080
    default: wanted = .hd4K3840x2160
    }
    // Falls back to whatever the session already has rather than forcing a
    // preset the device cannot do — .high is a working default, just a hot one.
    if session.canSetSessionPreset(wanted) { session.sessionPreset = wanted }
    else if session.canSetSessionPreset(.hd1280x720) { session.sessionPreset = .hd1280x720 }
  }

  /// Frame rate for a running session, applied to the device.
  ///
  /// Separate from setup because the PREVIEW-REUSE path in startStream needs it:
  /// the session it inherits was locked to the preview's 30fps, and nothing was
  /// re-locking it, so a 60fps broadcast quietly captured at 30.
  private func applyFrameRate(_ fps: Int) {
    guard let device = videoDeviceInput?.device else { return }
    do {
      try device.lockForConfiguration()
      device.activeVideoMinFrameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
      device.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
      device.unlockForConfiguration()
    } catch {
      Self.log("frame rate \(fps) rejected: \(error)")
    }
  }

  /// Attach the video data output — ONLY once we are actually going live.
  ///
  /// This output is what feeds the encoder, and nothing else reads it:
  /// `captureOutput` opens with `guard isStreaming`. Attached during preview it
  /// therefore did nothing but cost — and it costs a lot, because
  /// `videoSettings` forces every frame out of the sensor's native YUV 420f into
  /// 32-bit BGRA. Sitting on the Go Live tab, the phone was converting a
  /// full-resolution frame 30 times a second and dropping every one of them.
  ///
  /// Exactly the reasoning that already keeps the mic out of the preview path
  /// (see attachAudioIfNeeded); this is the more expensive half of it.
  /// Idempotent — videoOutput is the guard, and teardown clears it with the
  /// session it belonged to.
  private func attachVideoOutputIfNeeded() {
    guard let session = captureSession, videoOutput == nil else { return }
    let output = AVCaptureVideoDataOutput()
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    output.setSampleBufferDelegate(self, queue: sessionQueue)
    output.alwaysDiscardsLateVideoFrames = true
    session.beginConfiguration()
    if session.canAddOutput(output) { session.addOutput(output) }
    session.commitConfiguration()
    self.videoOutput = output
    // Orientation AND mirroring, because both were previously established at
    // setup time and then only ever re-applied on a camera flip. An output that
    // appears after a flip has to be told which camera it is carrying, or the
    // front camera goes out un-mirrored.
    if let connection = output.connection(with: .video) {
      if connection.isVideoOrientationSupported {
        connection.videoOrientation = captureVideoOrientation
      }
      if connection.isVideoMirroringSupported {
        connection.automaticallyAdjustsVideoMirroring = false
        connection.isVideoMirrored = (currentCameraPosition == .front)
      }
    }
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
    // Finalise the local recording FIRST, while the writer inputs are still
    // valid — after this the capture outputs are torn away underneath them.
    finishRecordingIfNeeded()
    recordingFailed = false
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

  /**
   Lock the app — screen AND capture — to one orientation. Resolves when the
   rotation has actually SETTLED (or immediately, if nothing needed to move).

   Two halves, and they must not drift: a portrait UI over a landscape capture
   connection streams a sideways picture with an upright overlay burned onto it.

   `portraitCapture` is assigned synchronously so a startPreview arriving right
   behind this call already sees it. The CONNECTION mutation goes on
   `sessionQueue`: every other reader/writer of the capture graph runs there, and
   reaching into a live AVCaptureConnection from this module's method queue while
   the session is being configured is the kind of cross-queue mutation that
   stalls the capture pipeline.

   WHY THIS IS A PROMISE — the whole go-live sequencing story.

   The app used to rotate as a side effect of navigating: push the live screen,
   and a navigation-state listener fires lockOrientation mid-transition. That
   put three heavyweights on the main thread at once — the RNS push transition,
   the forced rotation, and the camera hand-over — and on device they piled up
   into a measured NINE-SECOND main-thread stall (probe file, iPhone 14: lock at
   t+0.00, next main-queue turn at t+9.01), felt by the user as the live screen
   frozen mid-layout. Making the call awaitable lets GoLiveScreen do these one
   at a time instead: rotate FIRST, on the viewfinder, and only navigate once
   this resolves — so the push transition starts in a world that is already
   landscape and nothing races.

   The promise always resolves, never rejects — worst case it resolves after
   the retry window with the rotation still pending, because a broadcast must
   never be blocked on cosmetics. Callers that don't care (App.js's
   reconciliation on every route change) just ignore the result.
   */
  @objc func lockOrientation(
    _ orientation: NSString,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    // Side-aware: "landscape-left"/"landscape-right" name the INTERFACE
    // orientation (landscape-right = home indicator on the right). Plain
    // "landscape" keeps its historical meaning (right). The capture
    // connection must agree with the interface side or the encoded video is
    // upside down for the half of users who hold the phone the other way.
    let o = orientation as String
    let mask: UIInterfaceOrientationMask
    switch o {
    case "landscape", "landscape-right":
      mask = .landscapeRight
      captureOrientationValue = .landscapeRight
    case "landscape-left":
      mask = .landscapeLeft
      captureOrientationValue = .landscapeLeft
    default:
      mask = .portrait
      captureOrientationValue = .portrait
    }
    sessionQueue.async { [weak self] in
      self?.applyCaptureOrientation()
    }

    DispatchQueue.main.async {
      AppDelegate.orientationLock = mask

      Self.rotate(to: mask, attemptsLeft: Self.rotationAttempts) {
        resolve(nil)
      }
    }
  }

  // MARK: - Device orientation sensing (PRISM-style "match how you hold it")
  //
  // Raw UIDevice orientation notifications — these report the PHYSICAL hold
  // even while the interface is locked portrait AND even when the user's
  // Control-Centre rotation lock is on (it gates interface rotation, not the
  // sensor). That is why this app never needs PRISM's "check your Auto-rotate
  // settings" toast. Emitted in INTERFACE naming: landscape-right = home
  // indicator right (UIDeviceOrientation is mirrored — see the mapping).
  private var orientationObserver: NSObjectProtocol?

  @objc func startDeviceOrientationUpdates() {
    DispatchQueue.main.async { [weak self] in
      guard let self, self.orientationObserver == nil else { return }
      UIDevice.current.beginGeneratingDeviceOrientationNotifications()
      self.orientationObserver = NotificationCenter.default.addObserver(
        forName: UIDevice.orientationDidChangeNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in
        self?.emitDeviceOrientation()
      }
      self.emitDeviceOrientation()
    }
  }

  @objc func stopDeviceOrientationUpdates() {
    DispatchQueue.main.async { [weak self] in
      guard let self, let observer = self.orientationObserver else { return }
      NotificationCenter.default.removeObserver(observer)
      self.orientationObserver = nil
      UIDevice.current.endGeneratingDeviceOrientationNotifications()
    }
  }

  private func emitDeviceOrientation() {
    let name: String
    switch UIDevice.current.orientation {
    case .portrait: name = "portrait"
    case .portraitUpsideDown: name = "portraitUpsideDown"
    // UIDeviceOrientation.landscapeLeft = device top rotated LEFT = home
    // indicator on the RIGHT = interface landscape-RIGHT (and vice versa).
    case .landscapeLeft: name = "landscape-right"
    case .landscapeRight: name = "landscape-left"
    default: name = "unknown" // faceUp / faceDown — consumers keep last stable
    }
    sendEvent(withName: "onDeviceOrientation", body: ["orientation": name])
  }

  // How many times the rotation nudge is re-attempted, and how long between.
  // ~1.5s of cover in total: a real rotation transition completes well inside
  // it, and a genuinely impossible rotation gives up (and resolves) quietly.
  private static let rotationAttempts = 15
  private static let rotationRetryDelay = 0.1
  // Extra beat between "the scene reports the new orientation" and resolving.
  // The report flips at the START of UIKit's rotation transition; the animation
  // runs ~0.3s more. Resolving on the flip alone let GoLiveScreen push the live
  // screen mid-animation — and a native-stack push issued during an active
  // rotation transition is silently swallowed: the route committed, the screen
  // never appeared, and the user was left on a landscape viewfinder. Only paid
  // when a rotation actually ran; the already-settled path resolves instantly.
  private static let rotationSettleDelay = 0.5

  /**
   Rotate by telling UIKit the supported set changed — NOT by forcing geometry.

   Two failure modes measured on device shaped this method:

   - Forcing via `requestGeometryUpdate` moves the SCENE's geometry directly.
     When the view-controller hierarchy hasn't caught up, the scene lands in
     landscape while the window and root view stay at portrait bounds — on an
     iPhone 14 that was a landscape screen with every pixel past 1170 (the
     portrait width) clipped away. Never do this.

   - A single `setNeedsUpdateOfSupportedInterfaceOrientations` can land while
     UIKit is mid-transition and get swallowed. Hence the polling loop: nudge,
     wait a beat, check whether the scene actually rotated, repeat.

   The nudge is the sanctioned iOS 16+ route: UIKit re-queries the controllers
   and, if the current orientation is no longer supported, performs a REAL
   rotation transition — the kind that resizes the window, the root view and
   RN's layout together, atomically. It is a request, not a command, which is
   exactly why it cannot leave the geometry inconsistent.

   `completion` fires once the scene reports an orientation inside `mask` AND
   the transition animation has had time to finish (see rotationSettleDelay),
   or after the attempts run out — always on the main queue, exactly once.
   `didRotate` is recursion bookkeeping: it records that at least one attempt
   found the scene mismatched, i.e. a real rotation ran and its animation tail
   must be waited out before anyone navigates.
   */
  private static func rotate(
    to mask: UIInterfaceOrientationMask,
    attemptsLeft: Int,
    didRotate: Bool = false,
    completion: @escaping () -> Void
  ) {
    guard let scene = UIApplication.shared.connectedScenes
            .compactMap({ $0 as? UIWindowScene })
            .first(where: { $0.activationState == .foregroundActive })
            ?? UIApplication.shared.connectedScenes.first as? UIWindowScene
    else {
      completion()
      return
    }

    // Settled — the scene is inside the requested mask. If we had to rotate to
    // get here, hold completion until the transition animation is over too:
    // the orientation report flips at the START of the animation, and a screen
    // pushed during the remaining ~0.3s is silently dropped by the navigation
    // stack (measured on device — route committed, screen never appeared).
    if mask.contains(orientationMask(for: scene.interfaceOrientation)) {
      if didRotate {
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.rotationSettleDelay, execute: completion)
      } else {
        completion()
      }
      return
    }

    if #available(iOS 16.0, *) {
      // Nudge the whole controller chain, not just the root: presented modals
      // (dialogs) sit above it, and the mask UIKit reads is the composite.
      var vc = (scene.keyWindow ?? scene.windows.first)?.rootViewController
      while let current = vc {
        current.setNeedsUpdateOfSupportedInterfaceOrientations()
        vc = current.presentedViewController ?? current.children.last
      }
    } else {
      UIViewController.attemptRotationToDeviceOrientation()
    }

    guard attemptsLeft > 1 else {
      Self.log("rotation to mask \(mask.rawValue) never settled (still \(scene.interfaceOrientation.rawValue))")
      completion()
      return
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.rotationRetryDelay) {
      Self.rotate(to: mask, attemptsLeft: attemptsLeft - 1, didRotate: true, completion: completion)
    }
  }

  private static func orientationMask(for o: UIInterfaceOrientation) -> UIInterfaceOrientationMask {
    switch o {
    case .portrait: return .portrait
    case .portraitUpsideDown: return .portraitUpsideDown
    case .landscapeLeft: return .landscapeLeft
    case .landscapeRight: return .landscapeRight
    default: return .portrait
    }
  }
}
