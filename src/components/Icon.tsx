import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Banknote,
  Bell,
  Briefcase,
  Calendar,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  CircleExclamationPoint,
  CircleQuestionMark,
  CreditCard,
  Delete,
  Download,
  Ellipsis,
  Eye,
  EyeOff,
  FileText,
  Film,
  FingerprintPattern,
  Fuel,
  Gift,
  Grid3x3,
  HardDrive,
  Heart,
  Hourglass,
  House,
  Inbox,
  Info,
  Landmark,
  List,
  Lock,
  MessageCircle,
  MessageCircleOff,
  Moon,
  Nfc,
  Pencil,
  Percent,
  Plane,
  Plus,
  Quote,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldExclamationPoint,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Sun,
  Trash,
  User,
  Utensils,
  Wallet,
  X,
  Zap,
  Check,
  CircleCheckBig,
  Link,
  Minus,
  Users,
  type LucideIcon,
} from 'lucide-react-native';

import { useTheme } from '@/theme';
import type { ColorToken } from '@/theme/tokens';

import type { IconName } from './iconNames';

const MAP: Record<IconName, LucideIcon> = {
  shield: ShieldCheck,
  shieldAlert: ShieldExclamationPoint,
  finger: FingerprintPattern,
  lock: Lock,
  keypad: Grid3x3,
  del: Delete,
  alert: CircleExclamationPoint,
  chevL: ChevronLeft,
  chevR: ChevronRight,
  chevD: ChevronDown,
  chevsUp: ChevronsUp,
  arrowR: ArrowRight,
  drive: HardDrive,
  msgOff: MessageCircleOff,
  msg: MessageCircle,
  calCheck: CalendarCheck,
  cal: Calendar,
  bank: Landmark,
  card: CreditCard,
  plus: Plus,
  trash: Trash,
  phone: Smartphone,
  info: Info,
  pencil: Pencil,
  check: Check,
  eye: Eye,
  eyeOff: EyeOff,
  moon: Moon,
  sun: Sun,
  bell: Bell,
  hour: Hourglass,
  cash: Banknote,
  dl: Download,
  food: Utensils,
  fuel: Fuel,
  gift: Gift,
  swap: ArrowLeftRight,
  inbox: Inbox,
  note: FileText,
  home: House,
  list: List,
  user: User,
  nfc: Nfc,
  spark: Sparkles,
  quote: Quote,
  shop: ShoppingBag,
  bolt: Zap,
  heart: Heart,
  cart: ShoppingCart,
  film: Film,
  plane: Plane,
  more: Ellipsis,
  briefcase: Briefcase,
  refund: RotateCcw,
  percent: Percent,
  wallet: Wallet,
  help: CircleQuestionMark,
  x: X,
  search: Search,
  up: ArrowUp,
  down: ArrowDown,
  checkCircle: CircleCheckBig,
  minus: Minus,
  link: Link,
  users: Users,
};

export interface IconProps {
  name: IconName;
  size?: number;
  /** A theme token name, or a colour passed down from a parent that already resolved one. */
  color?: ColorToken | { raw: string };
  accessibilityLabel?: string;
}

/**
 * Lucide icon at the design's 1.75 px stroke. The HTML scales the stroke so it stays
 * 1.75 px at every size (stroke = 1.75 × 24 / size); we do the same.
 */
export function Icon({ name, size = 20, color = 'ink', accessibilityLabel }: IconProps) {
  const t = useTheme();
  const Cmp = MAP[name];
  const resolved = typeof color === 'string' ? t.c[color] : color.raw;
  return (
    <Cmp
      size={size}
      color={resolved}
      strokeWidth={(1.75 * 24) / size}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
