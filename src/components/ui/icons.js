import React from 'react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Plus,
  Minus,
  Settings,
  History,
  Share2,
  RotateCcw,
  SwitchCamera,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Play,
  Pencil,
  Trash2,
  Radio,
  Camera,
  Mic,
  Bell,
  Layers,
  Sparkles,
  Trophy,
  Zap,
  Users,
  House,
  Undo2,
  Redo2,
  MoreHorizontal,
  Square,
  WifiOff,
  Maximize,
  Gauge,
  Activity,
  Film,
  MicOff,
  Flashlight,
  ArrowUpDown,
  ChevronUp,
  GripVertical,
  Image as ImageLucide,
  UploadCloud,
  Search,
  Megaphone,
  Globe,
  Tv,
  SlidersHorizontal,
  Clapperboard,
  Calendar,
  CalendarDays,
  Wrench,
  TrendingDown,
  TrendingUp,
  Heart,
  Video,
  Smartphone,
  Repeat,
  Gift,
  PartyPopper,
  Star,
  X,
  Palette,
  Clock,
  BatteryMedium,
  SignalHigh,
  Thermometer,
} from 'lucide-react-native';

// Single source of truth for line icons across the app. Every glyph comes
// from lucide-react-native, which is built on the `react-native-svg` we
// already ship — no icon font, no native linking, every glyph theme-coloured
// via the `color` prop.
//
// We bake in a slightly lighter stroke than lucide's default (2). 1.75 reads
// as more refined / considered and sits better next to our type. Tweak STROKE
// here and the whole app moves in lockstep.
//
// Brand marks lucide doesn't carry (the Google "G", the padel mark) stay as
// hand-drawn SVGs in `features/auth/icons.js`.
const STROKE = 1.75;
const DEFAULT_SIZE = 20;
const DEFAULT_COLOR = '#737373';

const make = Glyph =>
  function Icon({size = DEFAULT_SIZE, color = DEFAULT_COLOR, strokeWidth = STROKE, ...rest}) {
    return <Glyph size={size} color={color} strokeWidth={strokeWidth} {...rest} />;
  };

export const MailIcon = make(Mail);
export const LockIcon = make(Lock);
export const EyeIcon = make(Eye);
export const EyeOffIcon = make(EyeOff);
export const PlusIcon = make(Plus);
export const MinusIcon = make(Minus);
export const SettingsIcon = make(Settings);
export const HistoryIcon = make(History);
export const ShareIcon = make(Share2);
export const ResetIcon = make(RotateCcw);
export const SwitchCameraIcon = make(SwitchCamera);
export const BackIcon = make(ArrowLeft);
export const CheckIcon = make(Check);
export const ChevronDownIcon = make(ChevronDown);
export const ChevronLeftIcon = make(ChevronLeft);
export const ChevronRightIcon = make(ChevronRight);
export const ChevronUpIcon = make(ChevronUp);
export const GripIcon = make(GripVertical);
export const PlayIcon = make(Play);
export const EditIcon = make(Pencil);
export const TrashIcon = make(Trash2);
export const ImageIcon = make(ImageLucide);
export const UploadIcon = make(UploadCloud);
export const SearchIcon = make(Search);
export const LiveIcon = make(Radio);
export const CameraIcon = make(Camera);
export const MicIcon = make(Mic);
export const BellIcon = make(Bell);
export const LayersIcon = make(Layers);
export const SparklesIcon = make(Sparkles);
export const TrophyIcon = make(Trophy);
export const ZapIcon = make(Zap);
export const TeamsIcon = make(Users);
export const HomeIcon = make(House);
export const UndoIcon = make(Undo2);
export const RedoIcon = make(Redo2);
export const MoreIcon = make(MoreHorizontal);
export const StopIcon = make(Square);
export const WifiOffIcon = make(WifiOff);
export const ResolutionIcon = make(Maximize);
export const QualityIcon = make(Gauge);
export const BitrateIcon = make(Activity);
export const FrameRateIcon = make(Film);
export const MicOffIcon = make(MicOff);
export const FlashlightIcon = make(Flashlight);
export const SwapIcon = make(ArrowUpDown);
export const MegaphoneIcon = make(Megaphone);
export const GlobeIcon = make(Globe);
export const TvIcon = make(Tv);
export const SlidersIcon = make(SlidersHorizontal);
export const ClapperboardIcon = make(Clapperboard);
export const CalendarIcon = make(Calendar);
export const CalendarDaysIcon = make(CalendarDays);
export const WrenchIcon = make(Wrench);
export const TrendingDownIcon = make(TrendingDown);
export const TrendingUpIcon = make(TrendingUp);
export const HeartIcon = make(Heart);
export const VideoIcon = make(Video);
export const SmartphoneIcon = make(Smartphone);
export const RepeatIcon = make(Repeat);
export const GiftIcon = make(Gift);
export const PartyPopperIcon = make(PartyPopper);
export const StarIcon = make(Star);
export const CloseIcon = make(X);
export const PaletteIcon = make(Palette);
export const ClockIcon = make(Clock);
export const BatteryIcon = make(BatteryMedium);
export const SignalIcon = make(SignalHigh);
export const ThermometerIcon = make(Thermometer);

