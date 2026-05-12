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

RCT_EXTERN_METHOD(stopStream:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(updateOverlay:(NSString *)base64Png)
RCT_EXTERN_METHOD(setOverlayVisible:(BOOL)visible)

@end
