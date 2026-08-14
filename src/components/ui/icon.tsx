/**
 * 图标统一出口（FRONTEND-SPEC 附录 A）。
 *
 * P0：全站禁止 emoji 作图标，一律走 lucide-react 描边图标。
 * 装饰性图标默认 aria-hidden；需要语义时由调用方传 aria-label 并去掉 aria-hidden。
 */
import {
  Activity,
  AlertTriangle,
  BedDouble,
  Bell,
  BellRing,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardList,
  Clock,
  Database,
  Download,
  Droplet,
  Eye,
  FilePlus,
  FileText,
  Filter,
  Fingerprint,
  FlaskConical,
  Paperclip,
  HeartPulse,
  Home,
  Hospital,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Minus,
  Moon,
  MoreHorizontal,
  Pencil,
  Pill,
  Plus,
  PlusCircle,
  RefreshCw,
  Scan,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Sun,
  Tag,
  TestTube,
  Trash2,
  TrendingDown,
  TrendingUp,
  Type,
  Unlock,
  Upload,
  User,
  UserPlus,
  Users,
  Weight,
  X,
  type LucideIcon,
} from 'lucide-react';

/** 原型雪碧图 id -> lucide 组件（附录 A 全量映射）。 */
export const ICONS = {
  home: Home,
  fileText: FileText,
  pill: Pill,
  activity: Activity,
  user: User,
  users: Users,
  plus: Plus,
  minus: Minus,
  bell: Bell,
  lock: Lock,
  unlock: Unlock,
  calendar: Calendar,
  upload: Upload,
  download: Download,
  camera: Camera,
  check: Check,
  checkCircle: CheckCircle,
  circle: Circle,
  alertTriangle: AlertTriangle,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  filter: Filter,
  trendingUp: TrendingUp,
  trendingDown: TrendingDown,
  clipboardList: ClipboardList,
  userPlus: UserPlus,
  plusCircle: PlusCircle,
  hospital: Hospital,
  clock: Clock,
  shieldCheck: ShieldCheck,
  search: Search,
  moreHorizontal: MoreHorizontal,
  pencil: Pencil,
  trash2: Trash2,
  x: X,
  sun: Sun,
  moon: Moon,
  type: Type,
  fingerprint: Fingerprint,
  keyRound: KeyRound,
  stethoscope: Stethoscope,
  bedDouble: BedDouble,
  testTube: TestTube,
  scan: Scan,
  heartPulse: HeartPulse,
  droplet: Droplet,
  weight: Weight,
  eye: Eye,
  paperclip: Paperclip,
  database: Database,
  refresh: RefreshCw,
  building2: Building2,
  flaskConical: FlaskConical,
  calendarPlus: CalendarPlus,
  tag: Tag,
  mapPin: MapPin,
  bellRing: BellRing,
  calendarClock: CalendarClock,
  filePlus: FilePlus,
  calendarCheck: CalendarCheck,
  settings: Settings,
  spinner: Loader2,
  smartphone: Smartphone,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export interface IconProps {
  name: IconName;
  /** 像素尺寸，默认 18（原型 .ico）；紧凑处传 16。 */
  size?: number;
  className?: string;
  /** 传入后图标进入无障碍树，否则默认装饰性 aria-hidden。 */
  label?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 18, className, label, strokeWidth = 1.75 }: IconProps) {
  const Cmp = ICONS[name];
  return (
    <Cmp
      width={size}
      height={size}
      strokeWidth={strokeWidth}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
      focusable="false"
    />
  );
}
