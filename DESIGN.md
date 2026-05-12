---
name: Pro-Broadcast Interface
colors:
  surface: '#131313'
  surface-dim: '#131313'
  surface-bright: '#3a3939'
  surface-container-lowest: '#0e0e0e'
  surface-container-low: '#1c1b1b'
  surface-container: '#201f1f'
  surface-container-high: '#2a2a2a'
  surface-container-highest: '#353534'
  on-surface: '#e5e2e1'
  on-surface-variant: '#b9cacb'
  inverse-surface: '#e5e2e1'
  inverse-on-surface: '#313030'
  outline: '#849495'
  outline-variant: '#3b494b'
  surface-tint: '#00dbe9'
  primary: '#dbfcff'
  on-primary: '#00363a'
  primary-container: '#00f0ff'
  on-primary-container: '#006970'
  inverse-primary: '#006970'
  secondary: '#c8c6c5'
  on-secondary: '#313030'
  secondary-container: '#474746'
  on-secondary-container: '#b7b5b4'
  tertiary: '#fff3f1'
  on-tertiary: '#690003'
  tertiary-container: '#ffcec7'
  on-tertiary-container: '#c1000a'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#7df4ff'
  primary-fixed-dim: '#00dbe9'
  on-primary-fixed: '#002022'
  on-primary-fixed-variant: '#004f54'
  secondary-fixed: '#e5e2e1'
  secondary-fixed-dim: '#c8c6c5'
  on-secondary-fixed: '#1c1b1b'
  on-secondary-fixed-variant: '#474746'
  tertiary-fixed: '#ffdad5'
  tertiary-fixed-dim: '#ffb4aa'
  on-tertiary-fixed: '#410001'
  on-tertiary-fixed-variant: '#930005'
  background: '#131313'
  on-background: '#e5e2e1'
  surface-variant: '#353534'
typography:
  headline-xl:
    fontFamily: Lexend
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Lexend
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Lexend
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.2'
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.5'
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
  label-bold:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '700'
    lineHeight: '1'
    letterSpacing: 0.05em
  stats-num:
    fontFamily: Lexend
    fontSize: 40px
    fontWeight: '800'
    lineHeight: '1'
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 8px
  gutter: 24px
  margin: 40px
  touch-target-min: 56px
---

## Brand & Style

This design system is engineered for high-stakes, live sports environments where speed, clarity, and precision are paramount. The aesthetic is **Modern Minimalist with a Tactile edge**, optimized specifically for field technicians and broadcast producers operating in varying lighting conditions.

The brand personality is authoritative and high-performance. It draws from **High-Contrast Minimalism** to ensure data is legible at a glance, while incorporating **Tactile UI** elements—large, accessible touch targets—to facilitate error-free operation in outdoor or mobile landscape scenarios. The emotional response is one of controlled urgency and technical reliability.

## Colors

The palette is anchored by a **Deep Charcoal background (#0D0D0D)** to minimize screen glare and maximize the perceived contrast of data. The **Primary Accent is Electric Blue (#00F0FF)**, reserved exclusively for active states, primary actions, and "Live" indicators to draw immediate eye focus.

- **Primary:** Electric Blue for interactive elements and highlights.
- **Secondary:** Surface charcoal (#1A1A1A) for card backgrounds and container layering.
- **Tertiary:** Signal Red (#FF3B30) used sparingly for critical alerts or "On-Air" recording states.
- **Neutral:** A scale of cool grays to define hierarchy without adding visual noise.

This high-contrast dark mode ensures that the interface remains legible even under direct sunlight when used on high-brightness field monitors.

## Typography

Typography in this design system prioritizes "scannability." **Lexend** is utilized for all headlines and numerical data; its athletic, wide-aperture DNA provides the "broadcast feel" required for sports while maintaining extreme legibility. Bold weights and tight letter-spacing for headlines create a sense of impact and importance.

**Inter** is the workhorse for all functional UI, body text, and labels. It provides a clean, neutral balance to the aggressive headline style. For labels, an uppercase treatment with increased letter-spacing is used to distinguish metadata from content.

## Layout & Spacing

The layout is a **12-column fluid grid** optimized for **landscape orientation (16:9 and 16:10)**. Given the outdoor use case, margins are generous (40px) to ensure thumb-reach comfort on mobile devices and to prevent content from hitting the physical edges of bezel-less monitors.

The spacing rhythm follows an 8px base unit. A critical constraint of the system is the **56px minimum touch target height** for all interactive elements, accommodating gloved hands or rapid movement. Elements should prioritize horizontal expansion to leverage the landscape aspect ratio, using sidebars for secondary controls and wide central areas for video feeds or data visualizations.

## Elevation & Depth

This design system uses **Tonal Layers** rather than traditional shadows to define hierarchy, maintaining a minimal and clean look. 

- **Level 0 (Base):** Deep Charcoal (#0D0D0D) for the main canvas.
- **Level 1 (Surface):** Slightly lighter charcoal (#1A1A1A) for cards and containers.
- **Level 2 (Overlay):** Used for active menus or modal dialogs.

To enhance the "Live" feel, semi-transparent **Glassmorphism** is applied to on-video overlays (score bugs, lower thirds). These elements use a heavy backdrop blur (20px) and a subtle 1px inner border to separate the UI from the dynamic video content beneath it.

## Shapes

The shape language is **Soft (0.25rem - 0.75rem)**. This provides a precision-engineered look that is more sophisticated than a standard rounded UI but more approachable than sharp corners. 

Buttons use the `rounded-lg` (0.5rem) setting to feel distinct and "pressable." Input fields and card containers use the base `rounded` (0.25rem) to maintain a structural, grid-aligned appearance. This subtle rounding helps users distinguish between interactive buttons and static informational containers.

## Components

### Buttons
Buttons are the primary tactile element. They must be a minimum of 56px in height. Primary buttons use the Electric Blue background with black text for maximum contrast. Secondary buttons use a ghost style with a 2px Electric Blue border.

### Input Fields
Inputs are displayed with a solid #1A1A1A background and a subtle 1px bottom-border only, keeping the interface minimal. The focus state triggers a full Electric Blue border and a glowing indicator.

### Chips & Status Indicators
Chips are used for category filtering and status (e.g., "LIVE", "REPLAY"). "LIVE" chips must use the Tertiary Red with a pulsing animation to indicate active broadcasting.

### Cards
Cards are used to group player stats or broadcast segments. They feature no borders or shadows; depth is created solely through the Level 1 Surface color (#1A1A1A).

### Landscape-Specific Components
- **Control Bar:** A persistent bottom or side bar for stream controls, utilizing large icons (32px) and high-contrast labels.
- **Data HUD:** Transparent, glassmorphic overlays designed to sit on top of live video feeds without obstructing critical action.