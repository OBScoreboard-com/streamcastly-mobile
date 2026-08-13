#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <React/RCTViewManager.h>

@interface RCT_EXTERN_MODULE(StreamingModule, RCTEventEmitter)

RCT_EXTERN_METHOD(startPreview:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(
  startStream:(NSString *)rtmpUrl
  width:(nonnull NSNumber *)width
  height:(nonnull NSNumber *)height
  fps:(nonnull NSNumber *)fps
  bitrate:(nonnull NSNumber *)bitrate
  audioSampleRate:(nonnull NSNumber *)audioSampleRate
  audioBitrate:(nonnull NSNumber *)audioBitrate
  resolve:(RCTPromiseResolveBlock)resolve
  reject:(RCTPromiseRejectBlock)reject
)

// Adds an additional RTMP destination to the running stream. Must be called
// AFTER startStream succeeds. Up to 2 secondaries (3 destinations total).
RCT_EXTERN_METHOD(
  addSecondaryDestination:(NSString *)rtmpUrl
  resolve:(RCTPromiseResolveBlock)resolve
  reject:(RCTPromiseRejectBlock)reject
)

RCT_EXTERN_METHOD(stopStream:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(updateOverlay:(NSString *)base64Png)
RCT_EXTERN_METHOD(setOverlayVisible:(BOOL)visible)
RCT_EXTERN_METHOD(setOverlayPosition:(NSString *)anchor)
RCT_EXTERN_METHOD(setAdaptiveEnabled:(BOOL)enabled)
RCT_EXTERN_METHOD(setMuted:(BOOL)value)
RCT_EXTERN_METHOD(setTorch:(BOOL)on)
// Arm local MP4 recording ("Save video after streaming"). Call before
// startStream; the file starts with the first live frame, stops with the
// stream, and lands in the photo library (emits onRecordingSaved).
RCT_EXTERN_METHOD(setLocalRecording:(BOOL)enabled)

RCT_EXTERN_METHOD(switchCamera:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(focusAt:(nonnull NSNumber *)x y:(nonnull NSNumber *)y)
RCT_EXTERN_METHOD(setZoom:(nonnull NSNumber *)factor)
// Camera Pro — manual exposure bias (-1..1), focus lock, white-balance preset.
RCT_EXTERN_METHOD(setExposureCompensation:(nonnull NSNumber *)value)
RCT_EXTERN_METHOD(setFocusMode:(NSString *)mode)
RCT_EXTERN_METHOD(setWhiteBalance:(NSString *)mode)
// Resolves when the rotation has settled — awaitable, so callers can sequence
// "rotate first, navigate after" instead of racing the two.
RCT_EXTERN_METHOD(lockOrientation:(NSString *)orientation resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)

// Viewfinder pre-flight: what the camera can do, and how the device is holding up.
RCT_EXTERN_METHOD(isRotationLocked:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(getCameraCapabilities:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(getDeviceStatus:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)

// Physical-hold sensing for "Auto" orientation (emits onDeviceOrientation).
RCT_EXTERN_METHOD(startDeviceOrientationUpdates)
RCT_EXTERN_METHOD(stopDeviceOrientationUpdates)

@end
