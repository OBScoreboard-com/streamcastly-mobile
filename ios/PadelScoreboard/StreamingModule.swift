import Foundation
import AVFoundation
import CoreImage
import React
import HaishinKit
import VideoToolbox

@objc(StreamingModule)
class StreamingModule: RCTEventEmitter, AVCaptureVideoDataOutputSampleBufferDelegate {

  // MARK: - Properties

  private var rtmpConnection: RTMPConnection?
  private var rtmpStream: RTMPStream?
  private var captureSession: AVCaptureSession?
  private var videoOutput: AVCaptureVideoDataOutput?

  private let sessionQueue = DispatchQueue(label: "com.padelscoreboard.session", qos: .userInteractive)
  private let ciContext = CIContext(options: [.useSoftwareRenderer: false])

  private var overlayImage: CIImage?
  private var overlayVisible = true

  private var currentRtmpUrl = ""
  private var currentBitrate = 2_500_000
  private var currentVideoWidth = 1280
  private var currentVideoHeight = 720
  private var isStreaming = false
  private var isTearingDown = false
  private var reconnectAttempts = 0
  private var reconnectTimer: Timer?
  private var bitrateTimer: Timer?
  private var statusTask: Task<Void, Never>?

  // MARK: - RCTEventEmitter

  override func supportedEvents() -> [String]! {
    return [
      "onStreamConnected",
      "onStreamDisconnected",
      "onStreamReconnecting",
      "onStreamError",
      "onBitrateUpdate",
      "onThermalThrottle",
    ]
  }

  override static func requiresMainQueueSetup() -> Bool { false }

  // MARK: - React Methods

  @objc func startPreview(
    _ resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    sessionQueue.async { [weak self] in
      guard let self else { return }
      if self.captureSession?.isRunning == true {
        resolve(nil)
        return
      }
      do {
        try self.setupCaptureSession(width: 1280, height: 720, fps: 30)
        self.captureSession?.startRunning()
        if let session = self.captureSession {
          DispatchQueue.main.async {
            NotificationCenter.default.post(
              name: NSNotification.Name("StreamingSessionReady"),
              object: session
            )
          }
        }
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
        self.currentRtmpUrl = rtmpUrl
        self.currentBitrate = bitrate.intValue
        self.currentVideoWidth = width.intValue
        self.currentVideoHeight = height.intValue
        if self.captureSession?.isRunning != true {
          try self.setupCaptureSession(width: width.intValue, height: height.intValue, fps: fps.intValue)
          self.captureSession?.startRunning()
          if let session = self.captureSession {
            DispatchQueue.main.async {
              NotificationCenter.default.post(
                name: NSNotification.Name("StreamingSessionReady"),
                object: session
              )
            }
          }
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

  @objc override func addListener(_ eventName: String) { super.addListener(eventName) }
  @objc override func removeListeners(_ count: Double) { super.removeListeners(count) }

  // MARK: - AVCaptureVideoDataOutput Delegate

  func captureOutput(_ output: AVCaptureOutput,
                     didOutput sampleBuffer: CMSampleBuffer,
                     from connection: AVCaptureConnection) {
    guard isStreaming else { return }
    guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    let composited = compositeOverlay(onto: pixelBuffer, from: sampleBuffer)
    guard let stream = rtmpStream else { return }
    Task {
      await stream.append(composited)
    }
  }

  // MARK: - CISourceOverCompositing overlay

  private func compositeOverlay(onto pixelBuffer: CVPixelBuffer,
                                from sampleBuffer: CMSampleBuffer) -> CMSampleBuffer {
    guard overlayVisible, let overlay = overlayImage else { return sampleBuffer }
    let frameImage = CIImage(cvPixelBuffer: pixelBuffer)
    let extent = frameImage.extent
    let scale = (extent.width * 0.35) / overlay.extent.width
    let scaledOverlay = overlay
      .transformed(by: CGAffineTransform(scaleX: scale, y: scale))
      .transformed(by: CGAffineTransform(translationX: extent.minX + extent.width * 0.02,
                                         y: extent.minY + extent.height * 0.04))
    guard let filter = CIFilter(name: "CISourceOverCompositing") else { return sampleBuffer }
    filter.setValue(scaledOverlay, forKey: kCIInputImageKey)
    filter.setValue(frameImage, forKey: kCIInputBackgroundImageKey)
    guard let output = filter.outputImage else { return sampleBuffer }
    ciContext.render(output, to: pixelBuffer, bounds: extent, colorSpace: CGColorSpaceCreateDeviceRGB())
    return sampleBuffer
  }

  // MARK: - Capture Session Setup

  private func setupCaptureSession(width: Int, height: Int, fps: Int) throws {
    let session = AVCaptureSession()
    session.beginConfiguration()
    guard
      let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
      let videoInput = try? AVCaptureDeviceInput(device: device),
      session.canAddInput(videoInput)
    else { throw NSError(domain: "StreamingModule", code: 1,
                         userInfo: [NSLocalizedDescriptionKey: "Camera unavailable"]) }
    session.addInput(videoInput)
    if let audioDevice = AVCaptureDevice.default(for: .audio),
       let audioInput = try? AVCaptureDeviceInput(device: audioDevice),
       session.canAddInput(audioInput) { session.addInput(audioInput) }
    let output = AVCaptureVideoDataOutput()
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    output.setSampleBufferDelegate(self, queue: sessionQueue)
    output.alwaysDiscardsLateVideoFrames = true
    if session.canAddOutput(output) { session.addOutput(output) }
    session.commitConfiguration()
    self.captureSession = session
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

  // MARK: - HaishinKit Setup

  private func setupHaishinKit(rtmpUrl: String, width: Int, height: Int, fps: Int,
                                bitrate: Int, audioSampleRate: Int, audioBitrate: Int) {
    let connection = RTMPConnection()
    let stream = RTMPStream(connection: connection)
    self.rtmpConnection = connection
    self.rtmpStream = stream

    Task {
      await stream.setVideoSettings(VideoCodecSettings(
        videoSize: CGSize(width: width, height: height),
        bitRate: bitrate,
        profileLevel: kVTProfileLevel_H264_Main_AutoLevel as String,
        maxKeyFrameIntervalDuration: 2
      ))
      await stream.setAudioSettings(AudioCodecSettings(bitRate: audioBitrate))
    }

    statusTask = Task { [weak self] in
      guard let self else { return }
      let statusStream = await connection.status
      for await status in statusStream {
        guard !Task.isCancelled else { break }
        switch status.code {
        case RTMPConnection.Code.connectSuccess.rawValue:
          try? await stream.publish("")
          self.isStreaming = true
          self.reconnectAttempts = 0
          self.sendEvent(withName: "onStreamConnected", body: nil)
          self.startBitrateMonitor()
        case RTMPConnection.Code.connectFailed.rawValue,
             RTMPConnection.Code.connectClosed.rawValue:
          self.isStreaming = false
          self.stopBitrateMonitor()
          // Don't schedule reconnect during a deliberate stop.
          if !self.isTearingDown {
            self.scheduleReconnect()
          }
        default:
          break
        }
      }
    }

    Task {
      try? await connection.connect(rtmpUrl)
    }
  }

  private func teardown() {
    isStreaming = false
    cancelReconnect()
    stopBitrateMonitor()
    statusTask?.cancel()
    statusTask = nil
    captureSession?.stopRunning()
    captureSession = nil
    let stream = rtmpStream
    let connection = rtmpConnection
    rtmpStream = nil
    rtmpConnection = nil
    Task { [weak self] in
      try? await stream?.close()
      try? await connection?.close()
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
        let url = self.currentRtmpUrl
        Task {
          try? await connection.connect(url)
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
    DispatchQueue.main.async { [weak self] in
      self?.bitrateTimer = Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { [weak self] _ in
        guard let self, let stream = self.rtmpStream else { return }
        let targetBitrate = self.currentBitrate
        let width = self.currentVideoWidth
        let height = self.currentVideoHeight
        Task { [weak self] in
          guard let self else { return }
          let info = await stream.info
          let bps = info.currentBytesPerSecond * 8
          self.sendEvent(withName: "onBitrateUpdate", body: ["bps": bps])
          if bps > 0 && bps < targetBitrate / 2 {
            self.sendEvent(withName: "onThermalThrottle", body: ["throttled": true])
            await stream.setVideoSettings(VideoCodecSettings(
              videoSize: CGSize(width: width, height: height),
              bitRate: targetBitrate * 6 / 10,
              profileLevel: kVTProfileLevel_H264_Main_AutoLevel as String,
              maxKeyFrameIntervalDuration: 2
            ))
          }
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
}
