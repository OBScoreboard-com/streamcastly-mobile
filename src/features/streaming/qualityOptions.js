// Stream quality option tables — the single source of truth for what the app
// offers as resolutions, frame rates, bitrates and rate-control modes.
//
// Shared by StreamSetupScreen (the Advanced form) and GoLiveScreen (the
// viewfinder's Format & Quality sheet) so the two surfaces can never drift
// apart. Values map 1:1 onto the native startStream(width, height, fps,
// bitrate, …) signature.

export const BITRATE_OPTIONS = [
  {label: '1 Mbps', value: 1000000},
  {label: '2.5 Mbps', value: 2500000},
  {label: '4 Mbps', value: 4000000},
  {label: '6 Mbps', value: 6000000},
];

export const RESOLUTION_OPTIONS = [
  {label: '720p', width: 1280, height: 720},
  {label: '1080p', width: 1920, height: 1080},
];

export const FPS_OPTIONS = [
  {label: '30 fps', value: 30},
  {label: '60 fps', value: 60},
];

export const QUALITY_OPTIONS = [
  {label: 'Adaptive', value: true, sublabel: 'Auto-lowers bitrate on weak networks'},
  {label: 'Constant', value: false, sublabel: 'Hold the target bitrate'},
];

// Look up a resolution option by its label, falling back to 720p — the label
// ('720p' | '1080p') is what Settings and the viewfinder persist.
export function resolutionByLabel(label) {
  return RESOLUTION_OPTIONS.find(r => r.label === label) || RESOLUTION_OPTIONS[0];
}
