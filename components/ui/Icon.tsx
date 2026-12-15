import {
  AlertCircle,
  BarChart3,
  Bell,
  BriefcaseBusiness,
  Camera,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  X,
  Database,
  Download,
  FileSpreadsheet,
  ListFilter,
  FlaskConical,
  Gauge,
  History,
  Info,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  LoaderCircle,
  LogOut,
  Menu,
  Moon,
  PanelLeft,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Upload,
  UserCircle,
  UsersRound,
  Wifi,
  WifiOff,
  type LucideIcon
} from "lucide-react";
import { cn } from "@/lib/ui";

export type IconName =
  | "account"
  | "alert"
  | "bell"
  | "camera"
  | "calendar"
  | "chart"
  | "check"
  | "chevronDown"
  | "chevronLeft"
  | "close"
  | "dashboard"
  | "data"
  | "database"
  | "download"
  | "filter"
  | "demo"
  | "grid"
  | "help"
  | "history"
  | "info"
  | "list"
  | "loading"
  | "logout"
  | "menu"
  | "moon"
  | "panel"
  | "people"
  | "search"
  | "settings"
  | "shield"
  | "spreadsheet"
  | "sun"
  | "upload"
  | "wifi"
  | "wifiOff"
  | "workorder";

interface IconProps {
  readonly name: IconName;
  readonly className?: string;
  readonly strokeWidth?: number;
}

const iconMap: Record<IconName, LucideIcon> = {
  account: UserCircle,
  alert: AlertCircle,
  bell: Bell,
  camera: Camera,
  calendar: CalendarDays,
  chart: BarChart3,
  check: CheckCircle2,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  close: X,
  dashboard: LayoutDashboard,
  data: Database,
  database: Database,
  download: Download,
  filter: ListFilter,
  demo: FlaskConical,
  grid: LayoutGrid,
  help: CircleHelp,
  history: History,
  info: Info,
  list: ListChecks,
  loading: LoaderCircle,
  logout: LogOut,
  menu: Menu,
  moon: Moon,
  panel: PanelLeft,
  people: UsersRound,
  search: Search,
  settings: Settings,
  shield: ShieldCheck,
  spreadsheet: FileSpreadsheet,
  sun: Sun,
  upload: Upload,
  wifi: Wifi,
  wifiOff: WifiOff,
  workorder: BriefcaseBusiness
};

export const isIconName = (value: string): value is IconName => value in iconMap;

export const Icon = ({
  name,
  className,
  strokeWidth = 2
}: IconProps): React.ReactElement => {
  const LucideIconComponent = iconMap[name] ?? Gauge;

  return (
    <LucideIconComponent
      aria-hidden="true"
      className={cn("h-5 w-5 shrink-0", className)}
      strokeWidth={strokeWidth}
    />
  );
};
