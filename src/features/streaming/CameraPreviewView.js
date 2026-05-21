import {requireNativeComponent} from 'react-native';

// Single registration point for the native CameraPreview view. RN's
// `requireNativeComponent` throws "Tried to register two views with the same
// name" if the same name is requested from more than one module at load
// time, so both StreamScreen and StreamPreviewScreen import this re-export
// rather than calling requireNativeComponent themselves.
const CameraPreviewView = requireNativeComponent('CameraPreview');

export default CameraPreviewView;
