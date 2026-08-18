#import <React/RCTViewManager.h>

@interface RCT_EXTERN_MODULE(CameraPreviewManager, RCTViewManager)

// Which way the BROADCAST is going out ("landscape" / "portrait"), which is not
// the same thing as which way the interface is facing — Go Live pins its
// interface portrait while the encode follows how the phone is held. Unset
// leaves the view on the interface orientation, which is what the live screen
// and the standalone preview want. See CameraPreviewManager.swift.
RCT_EXPORT_VIEW_PROPERTY(broadcastOrientation, NSString)

@end
