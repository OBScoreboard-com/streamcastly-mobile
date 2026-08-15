// Overlay-stack feature barrel (streams redesign — see docs/streams-redesign.md).
export {default as useOverlayStack} from './useOverlayStack';
export {default as OverlayManager} from './OverlayManager';
export {default as OverlayLibrarySheet} from './OverlayLibrarySheet';
export {default as OverlayPicker} from './OverlayPicker';
export {
  default as OverlayPlacementEditor,
  OverlayInspector,
  useOverlayScaleCap,
} from './OverlayPlacementEditor';
export {default as OverlayStackCanvas, usePreviewContext} from './OverlayStackCanvas';
export {default as useStackCapture} from './useStackCapture';
export {overlayStackHash, stackHasDynamicLayers, stackHasScoreboard} from './stackHash';
