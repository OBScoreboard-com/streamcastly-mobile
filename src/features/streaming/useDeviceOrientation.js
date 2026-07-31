import {useEffect, useState} from 'react';
import StreamingBridge, {STREAM_EVENTS} from './StreamingBridge';

// The PHYSICAL device orientation, from the raw sensor — the input for the
// "Auto — match how you hold it" format mode (PRISM-style).
//
// Deliberately not the interface orientation: the viewfinder UI stays locked
// portrait, and the sensor keeps reporting through the system rotation lock,
// which is why this app never needs PRISM's "check your phone's Auto-rotate
// settings" toast.
//
// Flat-on-a-table / face-up reads come back as 'unknown' and upside-down
// portrait is not a broadcast orientation — both keep the LAST STABLE value,
// so a phone laid down mid-setup doesn't flip the frame guide.
const STABLE = new Set(['portrait', 'landscape-left', 'landscape-right']);

export default function useDeviceOrientation(enabled = true) {
  const [orientation, setOrientation] = useState('portrait');

  useEffect(() => {
    if (!enabled) return undefined;
    const sub = StreamingBridge.addEventListener(
      STREAM_EVENTS.DEVICE_ORIENTATION,
      data => {
        const o = data?.orientation;
        if (STABLE.has(o)) setOrientation(o);
      },
    );
    StreamingBridge.startDeviceOrientationUpdates();
    return () => {
      sub.remove();
      StreamingBridge.stopDeviceOrientationUpdates();
    };
  }, [enabled]);

  return {
    // 'portrait' | 'landscape-left' | 'landscape-right' (interface naming:
    // landscape-right = home indicator on the right).
    orientation,
    isLandscape: orientation !== 'portrait',
  };
}
