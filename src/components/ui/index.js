// Barrel for screen-level UI primitives. Import shape:
//
//   import {Button, ScreenHeader, Card, Chip, ChipRow, TextField,
//           SectionLabel, HelperText, EmptyState, IconButton, Screen}
//   from '../components/ui';
//
// All primitives are theme-aware (consume useTheme internally). Keep
// raw RN imports (View, Text, etc.) for plain layout — primitives are for
// repeated patterns only.

export {default as Button} from './Button';
export {default as IconButton} from './IconButton';
export {DialogProvider, dialog, useDialog} from './Dialog';
export {default as ScreenHeader} from './ScreenHeader';
export {default as Card} from './Card';
export {default as SectionLabel} from './SectionLabel';
export {default as HelperText} from './HelperText';
export {default as TextField} from './TextField';
export {default as FlagControl} from './FlagControl';
export {Chip, ChipRow} from './Chip';
export {default as ListRow} from './ListRow';
export {default as OptionPickerSheet} from './OptionPickerSheet';
export {default as EmptyState} from './EmptyState';
export {default as Screen} from './Screen';
export {default as ColorPickerSheet, isLightColor} from './ColorPickerSheet';
export {default as ColorSwatchRow, COLOR_SWATCHES} from './ColorSwatchRow';
export {default as Backdrop} from './Backdrop';
export {default as FrostedPanel} from './FrostedPanel';
export {default as Reveal} from './Reveal';
// Line-icon set (lucide-react-native). Brand marks stay in features/auth/icons.
export * from './icons';
