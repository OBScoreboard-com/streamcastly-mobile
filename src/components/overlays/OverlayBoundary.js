import React from 'react';

/**
 * Error boundary for a single overlay render. Some overlays are third-party SVG
 * exports; if one fails to render (malformed art, unsupported feature) we drop
 * just that overlay instead of crashing the whole screen.
 */
export default class OverlayBoundary extends React.Component {
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  componentDidCatch(error) {
    if (__DEV__) console.warn('Overlay render failed:', error?.message);
  }

  render() {
    if (this.state.failed) return this.props.fallback ?? null;
    return this.props.children;
  }
}
